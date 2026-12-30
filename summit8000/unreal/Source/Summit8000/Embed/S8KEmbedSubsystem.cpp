#include "S8KEmbedSubsystem.h"

#include "../S8KFlyPawn.h"
#include "../S8KSkyController.h"
#include "S8KEmbedBridge.h"
#include "SS8KMapOverlay.h"

#include "Components/StaticMeshComponent.h"
#include "AssetCompilingManager.h"
#include "Camera/PlayerCameraManager.h"
#include "Engine/GameInstance.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/ViewportSplitScreen.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PawnMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "Framework/Application/SlateApplication.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformTime.h"
#include "IWebBrowserWindow.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "LandscapeHeightfieldCollisionComponent.h"
#include "LandscapeProxy.h"
#include "Misc/CommandLine.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "SWebBrowser.h"
#include "Styling/CoreStyle.h"
#include "UObject/UnrealType.h"
#include "UnrealClient.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "WebBrowserModule.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Layout/SBackgroundBlur.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SCanvas.h"
#include "Widgets/SOverlay.h"

DEFINE_LOG_CATEGORY_STATIC(LogS8KEmbed, Log, All);

static TAutoConsoleVariable<int32> CVarS8KEmbedDrawUnplaced(
	TEXT("s8k.Embed.DrawUnplaced"), 0,
	TEXT("1 also draws route points the web tool has not marked as placed, labelled as such. For testing only."));

static TAutoConsoleVariable<int32> CVarS8KEmbedShrinkView(
	TEXT("s8k.Embed.ShrinkView"), 1,
	TEXT("1 fits the 3D view into the space the panels leave. 0 leaves it full size behind them."));

namespace S8KEmbedPrivate
{
	/** Page start-up sizes in Slate units: BRIDGE.md section 8. */
	static double PanelSize(const FString& Edge)
	{
		if (Edge == TEXT("top"))
		{
			return 64.0;
		}
		if (Edge == TEXT("bottom"))
		{
			return 300.0;
		}
		return Edge == TEXT("right") ? 360.0 : 320.0;
	}

	static bool ReadPair(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field, FVector2D& Out)
	{
		if (!Object.IsValid() || !Object->HasTypedField<EJson::Array>(Field))
		{
			return false;
		}
		const TArray<TSharedPtr<FJsonValue>>& Pair = Object->GetArrayField(Field);
		if (Pair.Num() != 2 || Pair[0]->Type != EJson::Number || Pair[1]->Type != EJson::Number)
		{
			return false;
		}
		Out = FVector2D(Pair[0]->AsNumber(), Pair[1]->AsNumber());
		return true;
	}

	static bool ReadNumber(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field, double& Out)
	{
		if (!Object.IsValid() || !Object->HasTypedField<EJson::Number>(Field))
		{
			return false;
		}
		Out = Object->GetNumberField(Field);
		return true;
	}

	/** True only when the field is there and is true. */
	static bool IsTrue(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field)
	{
		return Object.IsValid() && Object->HasTypedField<EJson::Boolean>(Field) && Object->GetBoolField(Field);
	}

	static FString ReadText(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field)
	{
		return Object.IsValid() && Object->HasTypedField<EJson::String>(Field) ? Object->GetStringField(Field).Left(300) : FString();
	}

	static TArray<TSharedPtr<FJsonValue>> MakePair(double A, double B)
	{
		TArray<TSharedPtr<FJsonValue>> Out;
		Out.Add(MakeShared<FJsonValueNumber>(A));
		Out.Add(MakeShared<FJsonValueNumber>(B));
		return Out;
	}

	/** Adds the text to the list, broken at spaces so that no line is much over 110 characters. */
	static void AddWrapped(TArray<FString>& Out, const FString& Text)
	{
		TArray<FString> Words;
		Text.ParseIntoArray(Words, TEXT(" "));
		FString Line;
		for (const FString& Word : Words)
		{
			if (Line.Len() > 0 && Line.Len() + Word.Len() > 110)
			{
				Out.Add(Line);
				Line.Reset();
			}
			if (Line.Len() > 0)
			{
				Line += TEXT(" ");
			}
			Line += Word;
		}
		if (Line.Len() > 0)
		{
			Out.Add(Line);
		}
	}

	static FString Metres(double AltM)
	{
		return FString::Printf(TEXT("about %d m"), FMath::RoundToInt32(AltM));
	}
}

// ---------------------------------------------------------------------------------------------
// Start and stop

void US8KEmbedSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	bGlassTest = FParse::Param(FCommandLine::Get(), TEXT("S8KGlassTest"));
	bWanted = bGlassTest || FParse::Param(FCommandLine::Get(), TEXT("S8KEmbed"));

	bSayOtherPort = FParse::Param(FCommandLine::Get(), TEXT("S8KOtherPort"));
	TestStep = FParse::Param(FCommandLine::Get(), TEXT("S8KEmbedSelfTest")) ? 0 : -1;

	Protocol.NowMs = []() { return (FDateTime::UtcNow() - FDateTime(1970, 1, 1)).GetTicks() / ETimespan::TicksPerMillisecond; };
	Protocol.OnSend = [this](const FString& Text) { SendToPanels(Text, INDEX_NONE); };
	Protocol.OnRelay = [this](const FString& Text, int32 From) { SendToPanels(Text, From); };
	Protocol.OnStateChanged = [this](const TArray<FString>& Keys) { OnStateChanged(Keys); };
	Protocol.OnScene = [this](const FString& Type, const TSharedPtr<FJsonObject>& Payload) { OnScene(Type, Payload); };
	Protocol.OnPageConnected = [this]() { LevelWatch.Repeat(); };
	Protocol.OnNote = [](const FString& Text) { UE_LOG(LogS8KEmbed, Warning, TEXT("%s"), *Text); };

	IConsoleManager& Console = IConsoleManager::Get();
	ConsoleCommands.Add(Console.RegisterConsoleCommand(TEXT("s8k.Embed.Open"), TEXT("Dock the web tool panels."),
		FConsoleCommandDelegate::CreateUObject(this, &US8KEmbedSubsystem::OpenPanels)));
	ConsoleCommands.Add(Console.RegisterConsoleCommand(TEXT("s8k.Embed.Close"), TEXT("Remove the web tool panels."),
		FConsoleCommandDelegate::CreateUObject(this, &US8KEmbedSubsystem::ClosePanels)));
	ConsoleCommands.Add(Console.RegisterConsoleCommand(TEXT("s8k.Embed.Cloud"), TEXT("clear, wisps, collar, sea or closed-in, then an amount from 0 to 1."),
		FConsoleCommandWithArgsDelegate::CreateWeakLambda(this, [this](const TArray<FString>& Words)
		{
			if (Words.Num() > 0 && SetNamedCloud(Words[0].ToLower(), Words.Num() > 1 ? FCString::Atod(*Words[1]) : 0.5))
			{
				bOwnCloud = true;
			}
		})));
	ConsoleCommands.Add(Console.RegisterConsoleCommand(TEXT("s8k.Embed.Reload"), TEXT("Reload the web tool panels."),
		FConsoleCommandDelegate::CreateUObject(this, &US8KEmbedSubsystem::ReloadPanels)));

	TickHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &US8KEmbedSubsystem::Tick), 0.0f);
}

void US8KEmbedSubsystem::Deinitialize()
{
	FTSTicker::GetCoreTicker().RemoveTicker(TickHandle);
	for (IConsoleObject* Command : ConsoleCommands)
	{
		IConsoleManager::Get().UnregisterConsoleObject(Command);
	}
	ConsoleCommands.Reset();
	ClosePanels();
	Super::Deinitialize();
}

void US8KEmbedSubsystem::OpenPanels()
{
	bWanted = true;
	UGameViewportClient* Viewport = GetGameInstance()->GetGameViewportClient();
	if (bOpen || !Viewport)
	{
		return;   // Tick tries again once there is a window
	}
	if (!IWebBrowserModule::Get().IsWebModuleAvailable())
	{
		UE_LOG(LogS8KEmbed, Error, TEXT("Unreal's web browser module is not available, so no panels can be shown."));
		bWanted = false;
		return;
	}
	LoadPeaks();

	FString BaseUrl = TEXT("http://127.0.0.1:8000/summit8000/");
	FParse::Value(FCommandLine::Get(), TEXT("S8KWebUrl="), BaseUrl);
	if (!BaseUrl.EndsWith(TEXT("/")))
	{
		BaseUrl += TEXT("/");
	}
	FString EdgeList = TEXT("right+top");
	FParse::Value(FCommandLine::Get(), TEXT("S8KPanels="), EdgeList);
	TArray<FString> Asked;
	if (bGlassTest)
	{
		EdgeList.Reset();
	}
	EdgeList.ToLower().ParseIntoArray(Asked, TEXT("+"));

	bOverlay = Asked.Contains(TEXT("overlay"));
	if (bOverlay)
	{
		Asked.Reset();
		Asked.Add(TEXT("overlay"));   // it covers the whole window, so there is no room for edges
	}
	Panels.Reset();
	Bridges.Reset();
	for (const TCHAR* EdgeText : { TEXT("top"), TEXT("left"), TEXT("right"), TEXT("bottom"), TEXT("overlay") })
	{
		const FString Edge(EdgeText);
		if (!Asked.Contains(Edge))
		{
			continue;
		}
		const int32 Index = Panels.AddDefaulted();
		FPanel& Panel = Panels[Index];
		Panel.Edge = Edge;
		Panel.Url = S8KEmbedMath::PageUrl(BaseUrl, Edge, FParse::Param(FCommandLine::Get(), TEXT("S8KStartLive")));

		US8KEmbedBridge* Bridge = NewObject<US8KEmbedBridge>(this);
		Bridge->WidgetIndex = Index;
		// Handled in Tick, not here: the page is still inside its own call at this point.
		Bridge->OnMessage = [this](const FString& Text, int32 From) { Inbox.Emplace(Text, From); };
		Bridges.Add(Bridge);

		Panel.Browser = SNew(SWebBrowser)
			.InitialURL(Panel.Url)
			.ShowControls(false)
			.ShowAddressBar(false)
			.ShowErrorMessage(false)
			.ShowInitialThrobber(!bOverlay)
			.SupportsTransparency(bOverlay)
			.BrowserFrameRate(30)
			.BackgroundColor(bOverlay ? FColor(0, 0, 0, 0) : FColor(11, 16, 22))
			.OnLoadError(FSimpleDelegate::CreateUObject(this, &US8KEmbedSubsystem::OnPageLoadFailed, Index))
			.OnLoadCompleted(FSimpleDelegate::CreateUObject(this, &US8KEmbedSubsystem::OnPageLoaded, Index))
			.OnConsoleMessage_Lambda([Edge](const FString& Message, const FString& Source, int32 Line, EWebBrowserConsoleLogSeverity Severity)
			{
				if (Severity == EWebBrowserConsoleLogSeverity::Error || Severity == EWebBrowserConsoleLogSeverity::Fatal)
				{
					UE_LOG(LogS8KEmbed, Error, TEXT("[%s page] %s (%s:%d)"), *Edge, *Message, *Source, Line);
				}
				else
				{
					UE_LOG(LogS8KEmbed, Log, TEXT("[%s page] %s"), *Edge, *Message);
				}
			});
		// Page side: window.ue.summit8000.postmessage(text)
		Panel.Browser->BindUObject(TEXT("summit8000"), Bridge, true);
		UE_LOG(LogS8KEmbed, Display, TEXT("Panel %s: %s"), *Edge, *Panel.Url);
	}
	if (Panels.Num() == 0 && !bGlassTest)
	{
		UE_LOG(LogS8KEmbed, Error, TEXT("-S8KPanels= names no edge. Use left, right, top, bottom joined with +."));
		bWanted = false;
		return;
	}

	auto PanelBox = [this](const TCHAR* Edge) -> TSharedPtr<SWidget>
	{
		for (const FPanel& Panel : Panels)
		{
			if (Panel.Edge == Edge)
			{
				const float Size = (float)S8KEmbedPrivate::PanelSize(Panel.Edge);
				const bool bRow = Panel.Edge == TEXT("top") || Panel.Edge == TEXT("bottom");
				TSharedRef<SBox> Box = SNew(SBox)[Panel.Browser.ToSharedRef()];
				if (bRow)
				{
					Box->SetHeightOverride(Size);
				}
				else
				{
					Box->SetWidthOverride(Size);
				}
				return Box;
			}
		}
		return nullptr;
	};

	TSharedRef<SS8KMapOverlay> Overlay = SNew(SS8KMapOverlay, this);
	TSharedRef<SHorizontalBox> Middle = SNew(SHorizontalBox);
	Middle->SetVisibility(EVisibility::SelfHitTestInvisible);
	if (TSharedPtr<SWidget> Left = PanelBox(TEXT("left")))
	{
		Middle->AddSlot().AutoWidth()[Left.ToSharedRef()];
	}
	Middle->AddSlot().FillWidth(1.0f)[Overlay];
	if (TSharedPtr<SWidget> Right = PanelBox(TEXT("right")))
	{
		Middle->AddSlot().AutoWidth()[Right.ToSharedRef()];
	}
	TSharedRef<SVerticalBox> Whole = SNew(SVerticalBox);
	Whole->SetVisibility(EVisibility::SelfHitTestInvisible);
	if (TSharedPtr<SWidget> Top = PanelBox(TEXT("top")))
	{
		Whole->AddSlot().AutoHeight()[Top.ToSharedRef()];
	}
	Whole->AddSlot().FillHeight(1.0f)[Middle];
	if (TSharedPtr<SWidget> Bottom = PanelBox(TEXT("bottom")))
	{
		Whole->AddSlot().AutoHeight()[Bottom.ToSharedRef()];
	}

	Root = Whole;
	Centre = Overlay;
	Viewport->AddViewportWidgetContent(Whole, 10);
	bOpen = true;
	Panes.Reset();
	GlassAreas.Reset();
	bPanesKnown = false;
	NotesCorner = FVector2D(0.0, 1.0);
	if (bOverlay)
	{
		// From back to front: 3D view, marks and notes, blur, page.
		BlurCanvas = SNew(SCanvas);
		BlurCanvas->SetVisibility(EVisibility::HitTestInvisible);
		Glass = Panels[0].Browser;
		GlassBackdrop = BlurCanvas;
		GlassAreas.Add(FBox2D(FVector2D(0.0, 0.0), FVector2D(1.0, 1.0)));   // until the page says otherwise
		Viewport->AddViewportWidgetContent(BlurCanvas.ToSharedRef(), 11);
		Viewport->AddViewportWidgetContent(Glass.ToSharedRef(), 12);
	}
	if (bGlassTest)
	{
		OpenGlassTest();
	}
	LastWorld.Reset();     // makes Tick look at the level that is open now
	InputSetFor.Reset();
}

void US8KEmbedSubsystem::ClosePanels()
{
	bWanted = false;
	if (!bOpen)
	{
		return;
	}
	bOpen = false;
	UGameInstance* Instance = GetGameInstance();
	UGameViewportClient* Viewport = Instance ? Instance->GetGameViewportClient() : nullptr;
	if (Viewport)
	{
		if (Root.IsValid())
		{
			Viewport->RemoveViewportWidgetContent(Root.ToSharedRef());
		}
		if (Glass.IsValid())
		{
			Viewport->RemoveViewportWidgetContent(Glass.ToSharedRef());
			Viewport->RemoveViewportWidgetContent(GlassBackdrop.ToSharedRef());
		}
		ViewOrigin = FVector2D::ZeroVector;
		ViewSize = FVector2D(1.0, 1.0);
		if (Viewport->SplitscreenInfo.Num() > 0 && Viewport->SplitscreenInfo[ESplitScreenType::None].PlayerData.Num() > 0)
		{
			Viewport->SplitscreenInfo[ESplitScreenType::None].PlayerData[0] = FPerPlayerSplitscreenData(1.0f, 1.0f, 0.0f, 0.0f);
		}
	}
	for (int32 i = 0; i < Panels.Num(); ++i)
	{
		if (Panels[i].Browser.IsValid() && Bridges.IsValidIndex(i))
		{
			Panels[i].Browser->UnbindUObject(TEXT("summit8000"), Bridges[i], true);
		}
	}
	BlurCanvas.Reset();
	Glass.Reset();
	GlassBackdrop.Reset();
	Root.Reset();
	Centre.Reset();
	Panels.Reset();
	Bridges.Reset();
	Inbox.Reset();
	ClearScene();
	if (APlayerController* Player = GetPlayer())
	{
		Player->SetShowMouseCursor(false);
		Player->SetInputMode(FInputModeGameOnly());
	}
}

void US8KEmbedSubsystem::ReloadPanels()
{
	for (FPanel& Panel : Panels)
	{
		Panel.Browser->LoadURL(Panel.Url);
	}
}

void US8KEmbedSubsystem::LoadPeaks()
{
	Peaks.Reset();
	const FString File = FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectDir(), TEXT("../data/peaks.json")));
	FString Text;
	TArray<TSharedPtr<FJsonValue>> List;
	if (!FFileHelper::LoadFileToString(Text, *File) || !FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Text), List))
	{
		UE_LOG(LogS8KEmbed, Error, TEXT("Could not read %s, so peaks cannot be opened from the panels."), *File);
		return;
	}
	for (const TSharedPtr<FJsonValue>& Entry : List)
	{
		if (Entry->Type != EJson::Object)
		{
			continue;
		}
		const TSharedPtr<FJsonObject> Object = Entry->AsObject();
		S8KEmbedMath::FPeak Peak;
		Peak.Id = S8KEmbedPrivate::ReadText(Object, TEXT("id"));
		Peak.Name = S8KEmbedPrivate::ReadText(Object, TEXT("name"));
		if (!Peak.Id.IsEmpty() && S8KEmbedPrivate::ReadNumber(Object, TEXT("lat"), Peak.LatDeg)
			&& S8KEmbedPrivate::ReadNumber(Object, TEXT("lon"), Peak.LonDeg))
		{
			Peaks.Add(Peak);
		}
	}
	UE_LOG(LogS8KEmbed, Display, TEXT("Read %d peaks from %s"), Peaks.Num(), *File);

	Viewpoints.Empty();
	TSharedPtr<FJsonObject> Views;
	const FString ViewFile = FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectDir(), TEXT("embed-viewpoints.json")));
	if (FFileHelper::LoadFileToString(Text, *ViewFile)
		&& FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Text), Views) && Views.IsValid())
	{
		for (const S8KEmbedMath::FPeak& Peak : Peaks)
		{
			if (!Views->HasTypedField<EJson::Object>(Peak.Id))
			{
				continue;
			}
			const TSharedPtr<FJsonObject> View = Views->GetObjectField(Peak.Id);
			double X = 0.0;
			double Y = 0.0;
			double Z = 0.0;
			double Yaw = 0.0;
			double Pitch = 0.0;
			if (S8KEmbedPrivate::ReadNumber(View, TEXT("x"), X) && S8KEmbedPrivate::ReadNumber(View, TEXT("y"), Y)
				&& S8KEmbedPrivate::ReadNumber(View, TEXT("z"), Z) && S8KEmbedPrivate::ReadNumber(View, TEXT("yaw"), Yaw)
				&& S8KEmbedPrivate::ReadNumber(View, TEXT("pitch"), Pitch))
			{
				FViewpoint Viewpoint;
				Viewpoint.Eye = FVector(X, Y, Z);
				Viewpoint.Look = FRotator(Pitch, Yaw, 0.0);
				S8KEmbedPrivate::ReadNumber(View, TEXT("fov"), Viewpoint.Fov);
				Viewpoint.Fov = FMath::Clamp(Viewpoint.Fov, 15.0, 90.0);
				Viewpoints.Add(Peak.Id, Viewpoint);
			}
		}
	}

	Credits.Reset();
	SnowDates.Empty();
	const FString CreditFile = FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectDir(), TEXT("embed-credits.json")));
	TSharedPtr<FJsonObject> CreditObject;
	if (!FFileHelper::LoadFileToString(Text, *CreditFile)
		|| !FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Text), CreditObject) || !CreditObject.IsValid())
	{
		UE_LOG(LogS8KEmbed, Error, TEXT("Could not read %s: the terrain credits are missing from the screen."), *CreditFile);
		return;
	}
	CreditLine = CreditObject->HasTypedField<EJson::String>(TEXT("short")) ? CreditObject->GetStringField(TEXT("short")) : FString();
	if (CreditObject->HasTypedField<EJson::Array>(TEXT("full")))
	{
		for (const TSharedPtr<FJsonValue>& Line : CreditObject->GetArrayField(TEXT("full")))
		{
			Credits.Add(Line->AsString());
		}
	}
	if (CreditObject->HasTypedField<EJson::Object>(TEXT("snow")))
	{
		const TSharedPtr<FJsonObject> Snow = CreditObject->GetObjectField(TEXT("snow"));
		for (const S8KEmbedMath::FPeak& Peak : Peaks)
		{
			const FString Date = S8KEmbedPrivate::ReadText(Snow, *S8KEmbedMath::LevelName(Peak.Id));
			if (!Date.IsEmpty())
			{
				SnowDates.Add(S8KEmbedMath::LevelName(Peak.Id), Date);
			}
		}
	}
}

const S8KEmbedMath::FPeak* US8KEmbedSubsystem::FindPeak(const FString& Id) const
{
	return Peaks.FindByPredicate([&Id](const S8KEmbedMath::FPeak& Peak) { return Peak.Id == Id; });
}

APlayerController* US8KEmbedSubsystem::GetPlayer() const
{
	UGameInstance* Instance = GetGameInstance();
	return Instance ? Instance->GetFirstLocalPlayerController() : nullptr;
}

void US8KEmbedSubsystem::ShowNotice(const FString& Text, double Seconds)
{
	Notice = Text;
	NoticeUntil = FPlatformTime::Seconds() + Seconds;
	UE_LOG(LogS8KEmbed, Display, TEXT("%s"), *Text);
}

// ---------------------------------------------------------------------------------------------
// Pages

void US8KEmbedSubsystem::SendToPanels(const FString& JsonText, int32 ExceptPanel)
{
	// The page takes the message as a JSON string and parses it, so nothing in it can run as script.
	const FString Script = FString(TEXT("window.summit8000Receive&&window.summit8000Receive("))
		+ FS8KEmbedProtocol::ToJavaScriptString(JsonText) + TEXT(");");
	for (int32 i = 0; i < Panels.Num(); ++i)
	{
		if (i != ExceptPanel && Panels[i].Browser.IsValid())
		{
			Panels[i].Browser->ExecuteJavascript(Script);
		}
	}
}

void US8KEmbedSubsystem::OnPageLoadFailed(int32 Index)
{
	if (Panels.IsValidIndex(Index))
	{
		Panels[Index].RetryAt = FPlatformTime::Seconds() + 3.0;
		ShowNotice(FString::Printf(TEXT("Web tool not reached at %s. Is its server running? Trying again."), *Panels[Index].Url));
	}
}

void US8KEmbedSubsystem::OnPageLoaded(int32 Index)
{
	UE_LOG(LogS8KEmbed, Display, TEXT("Panel %d has loaded its page"), Index);
}

// ---------------------------------------------------------------------------------------------
// Every frame

bool US8KEmbedSubsystem::Tick(float DeltaSeconds)
{
	if (!bOpen)
	{
		if (bWanted && GetPlayer())
		{
			OpenPanels();
		}
		return true;
	}
	UGameInstance* Instance = GetGameInstance();
	UGameViewportClient* Viewport = Instance ? Instance->GetGameViewportClient() : nullptr;
	UWorld* World = Instance ? Instance->GetWorld() : nullptr;
	APlayerController* Player = GetPlayer();
	if (!Viewport || !World || !Player)
	{
		return true;   // between levels
	}
	const double Now = FPlatformTime::Seconds();

	if (World != LastWorld.Get())
	{
		OnNewWorld(World);
	}
	if (Root.IsValid() && !Root->IsParentValid())
	{
		Viewport->AddViewportWidgetContent(Root.ToSharedRef(), 10);
	}

	const TArray<TPair<FString, int32>> Messages = MoveTemp(Inbox);
	Inbox.Reset();
	for (const TPair<FString, int32>& Message : Messages)
	{
		Protocol.Receive(Message.Key, Message.Value, Now);
	}

	for (FPanel& Panel : Panels)
	{
		if (Panel.RetryAt > 0.0 && Now >= Panel.RetryAt)
		{
			Panel.RetryAt = 0.0;
			Panel.Browser->LoadURL(Panel.Url);
		}
	}

	UpdateInputMode();
	UpdateViewRect();

	if (!PendingLevel.IsEmpty())
	{
		// A few frames' wait lets the cover appear before loading stops the picture.
		if (--PendingLevelTicks <= 0)
		{
			const FString Package = PendingLevel;
			PendingLevel.Reset();
			UE_LOG(LogS8KEmbed, Display, TEXT("Opening level %s"), *Package);
			UGameplayStatics::OpenLevel(World, FName(*Package));
			LevelWatch.Asked();
		}
		TellPageAboutLevel();
		return true;
	}
	if (SettleTicks > 0)
	{
		if (--SettleTicks == 0)
		{
			LevelWatch.LevelUp();
			LastFrameAt = Now;
			ApplySun();
			ApplyWeather();
			DrapeRetries = 10;
			NextDrapeAt = 0.0;
			OpeningUntil = Now + 10.0;
			if (bSayOtherPort)
			{
				bSayOtherPort = false;
				ShowNotice(TEXT("Plans and settings you saved earlier are not shown this time, but are not lost. See the small black window."), 30.0);
			}
			if (bCameraWaiting)
			{
				ApplyCamera();
			}
			else if (bOpening)
			{
				GoToViewpoint();   // the page's overview may still come; it is then set aside
			}
		}
		return true;
	}
	LevelWatch.Frame(Now - LastFrameAt, FAssetCompilingManager::Get().GetNumRemainingAssets() > 0);
	LastFrameAt = Now;
	TellPageAboutLevel();
	if (DrapeRetries > 0 && Now >= NextDrapeAt)
	{
		DrapeAll();
		NextDrapeAt = Now + 1.0;
	}
	bOpening = bOpening && Now < OpeningUntil;
	UpdateCloud(DeltaSeconds);
	UpdateFlight(DeltaSeconds);
	UpdateLens();
	UpdateHazards();
	UpdateSight();
	if (!LevelWatch.bCovered)
	{
		UpdatePick(Now);
		UpdateCamera(Now);
	}
	UpdateSelfTest(Now);
	UpdateGlassTest(Now);
	return true;
}

void US8KEmbedSubsystem::OnNewWorld(UWorld* World)
{
	LastWorld = World;
	CurrentLevel = UWorld::RemovePIEPrefix(FPackageName::GetShortName(World->GetOutermost()->GetName()));
	Landscapes.Reset();
	for (TActorIterator<ALandscapeProxy> It(World); It; ++It)
	{
		Landscapes.Add(*It);
	}
	// The plume, the far ring and any saved route are meshes that could stop a trace before the
	// terrain does. The icefall is the one mesh that is ground.
	Scenery.Reset();
	for (TActorIterator<AStaticMeshActor> It(World); It; ++It)
	{
		const UStaticMeshComponent* Mesh = It->GetStaticMeshComponent();
		if (!Mesh || !Mesh->GetStaticMesh() || !Mesh->GetStaticMesh()->GetName().Contains(TEXT("Icefall")))
		{
			Scenery.Add(*It);
		}
	}
	NoticeUntil = 0.0;   // "Opening ..." has served its purpose
	if (const AS8KSkyController* Sky = FindSky())
	{
		LevelCloud = ReadCloud(Sky);
		CloudShown = LevelCloud;
		CloudGoal = LevelCloud;
		if (bOwnCloud)
		{
			ReadCloudLook(LastCloudLook);   // heights follow the summit, so work them out for this peak
		}
	}
	// A route overlay saved in the level would be drawn as well as the panel's. Going through the
	// fly camera keeps its R and T keys in step. Its help card would sit under the panels.
	int32 Hidden = 0;
	for (TActorIterator<AActor> It(World); It; ++It)
	{
		if (It->ActorHasTag(TEXT("S8KRoute")) || It->ActorHasTag(TEXT("S8KRouteLabel")))
		{
			It->SetActorHiddenInGame(true);
			++Hidden;
		}
	}
	const APlayerController* Player = GetPlayer();
	if (AS8KFlyPawn* Fly = Player ? Cast<AS8KFlyPawn>(Player->GetPawn()) : nullptr)
	{
		Fly->SetLayerVisible(TEXT("S8KRoute"), false);
		Fly->SetLayerVisible(TEXT("S8KRouteLabel"), false);
		Fly->bShowHelp = false;
	}
	UE_LOG(LogS8KEmbed, Display, TEXT("Level %s: %d landscape actors, %d saved route actors hidden"), *CurrentLevel, Landscapes.Num(), Hidden);

	const FString Chosen = StateText(TEXT("peakId"));
	// With "none chosen" the page is on its globe, and this must not pull it off.
	if (!IsNoneChosen(TEXT("peakId")) && (Chosen.IsEmpty() || S8KEmbedMath::LevelName(Chosen) != CurrentLevel))
	{
		// The level was opened from Unreal, not from a panel: the panels follow it.
		for (const S8KEmbedMath::FPeak& Peak : Peaks)
		{
			if (Peak.Id == S8KEmbedMath::HostPeakId(Peak.Id) && S8KEmbedMath::LevelName(Peak.Id) == CurrentLevel)
			{
				ClearScene();
				bCameraWaiting = false;
				ShownPeakId = Peak.Id;
				bOpening = true;
				LevelWatch.Choose(Peak.Id, Peak.Name, false);
				Protocol.SetLocalState(TEXT("peakId"), MakeShared<FJsonValueString>(Peak.Id), true);
				break;
			}
		}
	}
	UpdateOffset(StateText(TEXT("peakId")));
	for (TArray<FS8KMapPoint>* List : { &RouteLine, &Waypoints, &Markers })
	{
		for (FS8KMapPoint& Point : *List)
		{
			Point.bOnGround = false;   // it may have been placed on the level before this one
		}
	}
	Hazards.Laid = 0;
	Hazards.OffGround = 0;
	HazardsWantedAt = 0.0;
	SettleTicks = 5;
	bPoseSent = false;
}

FString US8KEmbedSubsystem::StateText(const TCHAR* Key) const
{
	const TSharedPtr<FJsonValue> Value = Protocol.GetState(Key);
	return Value.IsValid() && Value->Type == EJson::String ? Value->AsString() : FString();
}

bool US8KEmbedSubsystem::IsNoneChosen(const TCHAR* Key) const
{
	const TSharedPtr<FJsonValue> Value = Protocol.GetState(Key);
	return Value.IsValid() && Value->Type == EJson::Null;
}

void US8KEmbedSubsystem::TellPageAboutLevel()
{
	if (!LevelWatch.TakeNews())
	{
		return;
	}
	UE_LOG(LogS8KEmbed, Display, TEXT("Level of %s: %s %s"), *LevelWatch.PeakId, LevelWatch.StatusWord(), *LevelWatch.Reason);
	TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
	Payload->SetStringField(TEXT("peakId"), LevelWatch.PeakId);
	Payload->SetStringField(TEXT("status"), LevelWatch.StatusWord());
	if (!LevelWatch.Reason.IsEmpty())
	{
		Payload->SetStringField(TEXT("reason"), LevelWatch.Reason);
	}
	Protocol.Post(TEXT("level"), Payload);
}

bool US8KEmbedSubsystem::IsLayerOn(const TCHAR* Layer) const
{
	const TSharedPtr<FJsonValue> Value = Protocol.GetState(TEXT("layers"));
	if (!Value.IsValid() || Value->Type != EJson::Object)
	{
		return true;
	}
	const TSharedPtr<FJsonObject> Layers = Value->AsObject();
	return !Layers->HasTypedField<EJson::Boolean>(Layer) || Layers->GetBoolField(Layer);
}

// ---------------------------------------------------------------------------------------------
// Messages

void US8KEmbedSubsystem::OnStateChanged(const TArray<FString>& Keys)
{
	// The peak comes first in Keys, so a camera sent with it is held for the new level.
	for (const FString& Key : Keys)
	{
		if (Key == TEXT("peakId"))
		{
			OnPeakChosen(StateText(TEXT("peakId")));
		}
		else if (Key == TEXT("camera"))
		{
			bCameraWaiting = true;
			if (Flight.HasCamera())
			{
				Flight.Stop(TEXT("another view was chosen"));
			}
			if (PendingLevel.IsEmpty() && SettleTicks == 0)
			{
				ApplyCamera();
			}
		}
		else if (Key == TEXT("sun") && PendingLevel.IsEmpty())
		{
			ApplySun();
		}
		else if (Key == TEXT("weatherScenario"))
		{
			bOwnCloud = false;   // choosing a scenario takes the cloud back from the cloud controls
			if (PendingLevel.IsEmpty())
			{
				ApplyWeather();
			}
		}
	}
}

void US8KEmbedSubsystem::OnPeakChosen(const FString& PeakId)
{
	if (PeakId == ShownPeakId)
	{
		LevelWatch.Repeat();
		return;   // the same choice again: the page will not send its route a second time
	}
	ShownPeakId = PeakId;
	bOpening = true;
	OpeningUntil = FPlatformTime::Seconds() + 10.0;
	ClearScene();
	bCameraWaiting = false;
	PendingLevel.Reset();
	if (PeakId.IsEmpty())
	{
		LevelWatch.Clear();   // none chosen: the page is on its globe
		return;
	}
	const S8KEmbedMath::FPeak* Peak = FindPeak(PeakId);
	if (!Peak)
	{
		// Only peaks in peaks.json are opened: the id comes from a page and becomes a level name.
		LevelWatch.Fail(PeakId, TEXT("this mountain"), TEXT("this viewer does not know it"));
		return;
	}
	UpdateOffset(PeakId);
	const FString LevelName = S8KEmbedMath::LevelName(PeakId);
	if (LevelName == CurrentLevel)
	{
		LevelWatch.Choose(PeakId, Peak->Name, false);
		return;
	}
	const FString Package = FString(TEXT("/Game/Maps/")) + LevelName;
	if (!FPackageName::DoesPackageExist(Package))
	{
		LevelWatch.Fail(PeakId, Peak->Name, TEXT("no 3D level has been built for it on this computer"));
		return;
	}
	PendingLevel = Package;
	PendingLevelTicks = 4;
	LevelWatch.Choose(PeakId, Peak->Name, true);
}

void US8KEmbedSubsystem::UpdateOffset(const FString& PeakId)
{
	OffsetKm = FVector2D::ZeroVector;
	const S8KEmbedMath::FPeak* Peak = FindPeak(PeakId);
	const S8KEmbedMath::FPeak* Host = FindPeak(S8KEmbedMath::HostPeakId(PeakId));
	if (Peak && Host && Peak != Host)
	{
		OffsetKm = S8KEmbedMath::PeakOffsetKm(*Peak, *Host);
	}
}

void US8KEmbedSubsystem::OnScene(const FString& Type, const TSharedPtr<FJsonObject>& Payload)
{
	if (Type == TEXT("route"))
	{
		ReadRoute(Payload);
	}
	else if (Type == TEXT("markers"))
	{
		ReadMarkers(Payload);
	}
	else if (Type == TEXT("hazardCells"))
	{
		ReadHazards(Payload);
	}
	else if (Type == TEXT("flight"))
	{
		ReadFlight(Payload);
	}
	else if (Type == TEXT("cloudLook"))
	{
		ReadCloudLook(Payload);
	}
	else if (Type == TEXT("viewportRect"))
	{
		ReadViewportRect(Payload);
	}
	else if (Type == TEXT("glassRects"))
	{
		ReadGlassRects(Payload);
	}
}

void US8KEmbedSubsystem::ClearScene()
{
	RouteLine.Reset();
	Waypoints.Reset();
	Markers.Reset();
	RouteBasis.Reset();
	RouteAttribution.Reset();
	bHasSchematic = false;
	bRouteKnown = false;
	NotPlacedCount = 0;
	CampsNotPlaced = 0;
	bLineNotPlaced = false;
	bSampleKnown = false;
	bSampleMarkers = false;
	Hazards = FS8KHazardSet();
	bHazardsHeard = false;
	HazardsWantedAt = 0.0;   // a new peak: the web tool gets its time again
}

void US8KEmbedSubsystem::AddLine(const TArray<TSharedPtr<FJsonValue>>& Points, bool bSchematic)
{
	TArray<FVector2D> Corners;
	double LengthKm = 0.0;
	for (const TSharedPtr<FJsonValue>& Entry : Points)
	{
		if (Entry->Type != EJson::Array)
		{
			continue;
		}
		const TArray<TSharedPtr<FJsonValue>>& Numbers = Entry->AsArray();
		if (Numbers.Num() == 3 && Numbers[0]->Type == EJson::Number && Numbers[1]->Type == EJson::Number)
		{
			const FVector2D Corner(Numbers[0]->AsNumber(), Numbers[1]->AsNumber());
			LengthKm += Corners.Num() > 0 ? FVector2D::Distance(Corners.Last(), Corner) : 0.0;
			Corners.Add(Corner);
		}
	}
	if (Corners.Num() < 2)
	{
		return;
	}
	bHasSchematic = bHasSchematic || bSchematic;
	// Points along each leg, so the line follows the ground: every 40 m, or further apart on a
	// line so long that this would make more than about 1,500.
	const double StepKm = FMath::Max(0.04, LengthKm / 1500.0);
	for (int32 i = 0; i < Corners.Num(); ++i)
	{
		const FVector2D From = Corners[FMath::Max(0, i - 1)];
		const int32 Steps = FMath::Max(1, FMath::CeilToInt32(FVector2D::Distance(From, Corners[i]) / StepKm));
		for (int32 Step = (i == 0 ? Steps : 1); Step <= Steps; ++Step)
		{
			FS8KMapPoint Point;
			Point.Km = FMath::Lerp(From, Corners[i], (double)Step / Steps);
			Point.bStartsPiece = i == 0;
			Point.bSchematic = bSchematic;
			RouteLine.Add(Point);
		}
	}
}

void US8KEmbedSubsystem::ReadRoute(const TSharedPtr<FJsonObject>& Payload)
{
	using namespace S8KEmbedPrivate;
	const FString RoutePeak = ReadText(Payload, TEXT("peakId"));
	if (!RoutePeak.IsEmpty() && RoutePeak != StateText(TEXT("peakId")))
	{
		return;   // left over from the peak before; the right one follows
	}
	RouteLine.Reset();
	Waypoints.Reset();
	bRouteKnown = Payload->HasTypedField<EJson::String>(TEXT("routeId"));
	NotPlacedCount = 0;
	CampsNotPlaced = 0;
	bLineNotPlaced = false;
	RouteBasis = ReadText(Payload, TEXT("basis"));
	RouteAttribution = ReadText(Payload, TEXT("attribution"));
	bHasSchematic = false;
	const bool bDrawAll = CVarS8KEmbedDrawUnplaced.GetValueOnGameThread() != 0;

	if (Payload->HasTypedField<EJson::Array>(TEXT("waypoints")))
	{
		for (const TSharedPtr<FJsonValue>& Entry : Payload->GetArrayField(TEXT("waypoints")))
		{
			const TSharedPtr<FJsonObject> Object = Entry->Type == EJson::Object ? Entry->AsObject() : nullptr;
			FS8KMapPoint Point;
			double AltM = 0.0;
			if (!ReadPair(Object, TEXT("positionKm"), Point.Km) || !ReadNumber(Object, TEXT("altM"), AltM))
			{
				continue;
			}
			const bool bPlaced = IsTrue(Object, TEXT("placed"));
			if (!bPlaced)
			{
				++NotPlacedCount;
				CampsNotPlaced += ReadText(Object, TEXT("kind")).Contains(TEXT("camp")) ? 1 : 0;
				if (!bDrawAll)
				{
					continue;
				}
			}
			Point.bSummit = ReadText(Object, TEXT("kind")) == TEXT("summit");
			Point.bFeature = ReadText(Object, TEXT("kind")) == TEXT("feature");
			// Filled only when the page says the position was sourced.
			Point.bDerived = ReadText(Object, TEXT("placement")) != TEXT("sourced");
			Point.Label = ReadText(Object, TEXT("name")) + TEXT(", ") + Metres(AltM);
			if (!bPlaced)
			{
				Point.Label += TEXT(" (not placed, test only)");
			}
			// Whether a placed position is also verified is not said here: the first note always
			// calls routes and camps approximate.
			Waypoints.Add(Point);
		}
	}

	// Waypoints the page left out come in a list of their own, with no position. Where there is
	// such a list it alone is counted, so that nothing is counted twice.
	if (Payload->HasTypedField<EJson::Array>(TEXT("notPlaced")))
	{
		NotPlacedCount = 0;
		CampsNotPlaced = 0;
		for (const TSharedPtr<FJsonValue>& Entry : Payload->GetArrayField(TEXT("notPlaced")))
		{
			if (Entry->Type == EJson::Object)
			{
				++NotPlacedCount;
				CampsNotPlaced += ReadText(Entry->AsObject(), TEXT("kind")).Contains(TEXT("camp")) ? 1 : 0;
			}
		}
	}

	// Each entry of lines is drawn on its own: a gap between two is a gap in what is known.
	if (Payload->HasTypedField<EJson::Array>(TEXT("lines")))
	{
		for (const TSharedPtr<FJsonValue>& Entry : Payload->GetArrayField(TEXT("lines")))
		{
			const TSharedPtr<FJsonObject> Line = Entry->Type == EJson::Object ? Entry->AsObject() : nullptr;
			if (Line.IsValid() && Line->HasTypedField<EJson::Array>(TEXT("points")))
			{
				AddLine(Line->GetArrayField(TEXT("points")), ReadText(Line, TEXT("kind")) != TEXT("mapped"));
			}
		}
	}
	else if (Payload->HasTypedField<EJson::Array>(TEXT("polyline")))
	{
		// A page from before lines existed.
		const TArray<TSharedPtr<FJsonValue>>& Points = Payload->GetArrayField(TEXT("polyline"));
		bLineNotPlaced = Points.Num() > 1 && !IsTrue(Payload, TEXT("linePlaced"));
		if (!bLineNotPlaced || bDrawAll)
		{
			AddLine(Points, bLineNotPlaced);
		}
	}
	UE_LOG(LogS8KEmbed, Display, TEXT("Route %s: %d line points, %d waypoints drawn, %d not marked as placed"),
		*ReadText(Payload, TEXT("routeId")), RouteLine.Num(), Waypoints.Num(), NotPlacedCount);
	DrapeRetries = 10;
	NextDrapeAt = 0.0;
}

void US8KEmbedSubsystem::ReadMarkers(const TSharedPtr<FJsonObject>& Payload)
{
	using namespace S8KEmbedPrivate;
	if (!Payload->HasTypedField<EJson::Array>(TEXT("markers")))
	{
		return;
	}
	Markers.Reset();
	bSampleKnown = false;
	bSampleMarkers = false;
	for (const TSharedPtr<FJsonValue>& Entry : Payload->GetArrayField(TEXT("markers")))
	{
		const TSharedPtr<FJsonObject> Object = Entry->Type == EJson::Object ? Entry->AsObject() : nullptr;
		FS8KMapPoint Point;
		double AltM = 0.0;
		if (!ReadPair(Object, TEXT("positionKm"), Point.Km) || !ReadNumber(Object, TEXT("altM"), AltM))
		{
			continue;
		}
		Point.bMarker = true;
		// Measured only when the page says so.
		Point.bEstimated = !(Object->HasTypedField<EJson::Boolean>(TEXT("estimated")) && !Object->GetBoolField(TEXT("estimated")));
		Point.bSelected = IsTrue(Object, TEXT("selected"));
		Point.Label = ReadText(Object, TEXT("label")) + TEXT(", ") + Metres(AltM)
			+ (Point.bEstimated ? TEXT(" (position estimated)") : TEXT(""));
		bSampleKnown = bSampleKnown || Object->HasTypedField<EJson::Boolean>(TEXT("sample"));
		bSampleMarkers = bSampleMarkers || IsTrue(Object, TEXT("sample"));
		Markers.Add(Point);
	}
	DrapeRetries = FMath::Max(DrapeRetries, 1);
	NextDrapeAt = 0.0;
}

TArray<FString> US8KEmbedSubsystem::GetCaptions() const
{
	const double Now = FPlatformTime::Seconds();

	// The middle line: what applies at this moment, most important first. Sample data is always
	// first and never left out; after it there is room for two more.
	TArray<FString> Items;
	const bool bHollow = Markers.ContainsByPredicate([](const FS8KMapPoint& Point) { return Point.bEstimated; });
	if (Markers.Num() > 0 && (bSampleMarkers || !bSampleKnown))
	{
		Items.Add(FString(bSampleMarkers ? TEXT("SAMPLE DATA: team positions are invented examples") : TEXT("Team positions may be SAMPLE DATA"))
			+ (bHollow ? TEXT(", hollow = estimated") : TEXT("")));
	}
	else if (bHollow)
	{
		Items.Add(TEXT("Hollow marker: estimated position"));
	}
	if (Now < NoticeUntil)
	{
		Items.Add(Notice);
	}
	else if (!Protocol.HasLivePage(Now))
	{
		Items.Add(TEXT("Waiting for the web panels"));
	}
	if (bHasSchematic)
	{
		Items.Add(TEXT("Grey dashes: worked out, not mapped"));
	}
	if (CampsNotPlaced > 0 && !IsRouteOff())
	{
		Items.Add(FString::Printf(TEXT("%d camps %s: position unconfirmed"), CampsNotPlaced,
			CVarS8KEmbedDrawUnplaced.GetValueOnGameThread() != 0 ? TEXT("drawn for testing only") : TEXT("not shown")));
	}
	if (bRouteKnown && !IsRouteOff() && RouteLine.Num() == 0)
	{
		Items.Add(TEXT("No mapped route to show"));
	}
	if (Waypoints.ContainsByPredicate([](const FS8KMapPoint& Point) { return Point.bDerived; }))
	{
		Items.Add(TEXT("Hollow camp: position worked out, not sourced"));
	}

	TArray<FString> Out;
	if (bCreditsOpen)
	{
		if (AreHazardsOnShow())
		{
			S8KEmbedPrivate::AddWrapped(Out, FString(TEXT("Hazard areas, worked out from: ")) + (Hazards.Basis.IsEmpty() ? FString(TEXT("not stated by the web tool")) : Hazards.Basis) + TEXT("."));
			S8KEmbedPrivate::AddWrapped(Out, S8KEmbedHazards::NamesOf(TEXT("Not checked"), Hazards.NotChecked));
			S8KEmbedPrivate::AddWrapped(Out, S8KEmbedHazards::NamesOf(TEXT("Checked beside an estimated line"), Hazards.Estimated));
			S8KEmbedPrivate::AddWrapped(Out, S8KEmbedHazards::NamesOf(TEXT("Checked along a straight line between camps"), Hazards.Straight));
			Out.Add(TEXT("Outline: solid most serious, dashed middle, dotted least."));
			if (Hazards.bClasses)
			{
				Out.Add(TEXT("Orange-red: avalanche slope band. Yellow: runout exposure. Pink: fall consequence. Violet: lee loading."));
			}
			Out.Add(FString::Printf(TEXT("Hazard cells are %d m across; the web tool works them out near the route only."), FMath::RoundToInt32(Hazards.CellKm * 1000.0)));
		}
		for (const FString& Line : Credits)
		{
			S8KEmbedPrivate::AddWrapped(Out, Line);
		}
		if (!RouteBasis.IsEmpty() && RouteLine.Num() > 0)
		{
			Out.Add(FString(TEXT("Route: ")) + RouteBasis);
		}
		if (!RouteAttribution.IsEmpty())
		{
			Out.Add(FString(TEXT("Route and camps: ")) + RouteAttribution);
		}
	}
	// Without the page's glassRects the overlay's clear area is short, so notes share a line there.
	const bool bShort = bOverlay && !bPanesKnown;
	const FString Caution = FString(IsNightLightOn() ? TEXT("Illustrative cloud and night light, not a forecast.") : TEXT("Illustrative cloud, not a forecast."))
		+ TEXT(" Routes and camps approximate, not for navigation.");
	if (Items.Num() == 0)
	{
		Out.Add(Caution);
	}
	if (Items.Num() > 0)
	{
		FString Line = Items[0];
		for (int32 i = 1; i < FMath::Min(Items.Num(), 3); ++i)
		{
			Line += TEXT("  |  ");
			Line += *Items[i];
		}
		// What applies now goes first: sample data must be seen.
		if (bShort)
		{
			Out.Add(Line + TEXT("  |  ") + Caution);
		}
		else
		{
			Out.Add(Line);
			Out.Add(Caution);
		}
	}
	const FString HazardProblem = GetHazardProblem();
	if (!HazardProblem.IsEmpty())
	{
		Out.Add(HazardProblem);
	}
	const FString UncheckedNote = GetUncheckedNote();
	if (!UncheckedNote.IsEmpty())
	{
		Out.Add(UncheckedNote);   // with the warning lines, never dropped, never behind a click
	}
	if (AreHazardsOnShow())
	{
		// Never dropped while the layer is on, whether or not there are areas to draw: the page leaves
		// out its own warning because of the "hazardNotes" promise in hello.
		const FString HazardNote = TEXT("Hazard areas from slope shape only. Not an avalanche forecast.");
		// The line that stops the areas being misread stays in sight; what each outline and colour is
		// called is one click away.
		const FString HazardKey = S8KEmbedHazards::IsColourScale(Hazards)
			? FString(TEXT("Redder and solid outline: more serious ground, not more likely."))
			: FString(TEXT("Colour: type of ground. Outline: how serious, not how likely."));
		if (bOverlay)
		{
			Out.Add(HazardNote + TEXT(" ") + HazardKey);
		}
		else
		{
			Out.Add(HazardNote);
			Out.Add(HazardKey);
		}
	}
	FString Credit = CreditLine;
	if (const FString* Date = SnowDates.Find(CurrentLevel))
	{
		// The wording Copernicus asks for, with the year of the scene.
		Credit += FString::Printf(TEXT(" Contains modified Copernicus Sentinel data %s (snow on %s)."), *Date->Right(4), **Date);
	}
	Out.Add(Credit + (bCreditsOpen ? TEXT(" Click to close.") : TEXT(" Click for full credits.")));
	return Out;
}

// ---------------------------------------------------------------------------------------------
// Sky

void US8KEmbedSubsystem::ApplySun()
{
	const TSharedPtr<FJsonValue> Value = Protocol.GetState(TEXT("sun"));
	UWorld* World = LastWorld.Get();
	double Azimuth = 0.0;
	double Elevation = 0.0;
	if (!World || !Value.IsValid() || Value->Type != EJson::Object
		|| !S8KEmbedPrivate::ReadNumber(Value->AsObject(), TEXT("azimuthDeg"), Azimuth)
		|| !S8KEmbedPrivate::ReadNumber(Value->AsObject(), TEXT("elevationDeg"), Elevation)
		|| Elevation < -90.0 || Elevation > 90.0)
	{
		return;
	}
	for (TActorIterator<AS8KSkyController> It(World); It; ++It)
	{
		if (const S8KEmbedMath::FPeak* Peak = FindPeak(StateText(TEXT("peakId"))))
		{
			It->LatitudeDeg = (float)Peak->LatDeg;
		}
		int32 NearDay = It->DayOfYear;
		FDateTime Clock;
		if (FDateTime::ParseIso8601(*StateText(TEXT("now")), Clock))
		{
			NearDay = Clock.GetDayOfYear();
		}
		int32 Day = 1;
		double Hours = 12.0;
		S8KEmbedMath::SunToTime(It->LatitudeDeg, Azimuth, Elevation, NearDay, Day, Hours);
		It->HoursPerSecond = 0.0f;
		It->SetTime(Day, (float)Hours);
		UE_LOG(LogS8KEmbed, Verbose, TEXT("Sun asked %.2f / %.2f, set %.2f / %.2f"), Azimuth, Elevation, It->SunAzimuthDeg, It->SunElevationDeg);
		return;
	}
	ShowNotice(TEXT("This level has no sky controller, so the panel's clock does not move the sun."));
}

void US8KEmbedSubsystem::ApplyWeather()
{
	// Illustrative looks for the four named scenarios, not a forecast.
	if (bOwnCloud)
	{
		return;
	}
	const FString Scenario = StateText(TEXT("weatherScenario"));
	if (Scenario == TEXT("clear"))
	{
		SetNamedCloud(TEXT("clear"));
	}
	else if (Scenario == TEXT("valley-cloud"))
	{
		SetNamedCloud(TEXT("sea"));
	}
	else if (Scenario == TEXT("jet-wind"))
	{
		SetNamedCloud(TEXT("wisps"));
	}
	else if (Scenario == TEXT("storm"))
	{
		SetNamedCloud(TEXT("closed-in"), 0.7);
	}
	// None chosen: leave the level as it was built.
}

AS8KSkyController* US8KEmbedSubsystem::FindSky() const
{
	if (UWorld* World = LastWorld.Get())
	{
		for (TActorIterator<AS8KSkyController> It(World); It; ++It)
		{
			return *It;
		}
	}
	return nullptr;
}

bool US8KEmbedSubsystem::IsNightLightOn() const
{
	// Looked up by name, so that this builds with a sky controller from before it had the light.
	const AS8KSkyController* Sky = FindSky();
	const FBoolProperty* Light = Sky ? FindFProperty<FBoolProperty>(Sky->GetClass(), TEXT("bNightLightOn")) : nullptr;
	return Light && Light->GetPropertyValue_InContainer(Sky);
}

US8KEmbedSubsystem::FCloud US8KEmbedSubsystem::ReadCloud(const AS8KSkyController* Sky)
{
	FCloud Cloud;
	Cloud.Amount = Sky->CloudAmount;
	Cloud.BaseKm = Sky->CloudBaseKm;
	Cloud.DepthKm = Sky->CloudDepthKm;
	Cloud.Collar = Sky->CloudCollar;
	Cloud.RadiusKm = Sky->CollarRadiusKm;
	Cloud.Haze = Sky->Haze;
	return Cloud;
}

void US8KEmbedSubsystem::WriteCloud(AS8KSkyController* Sky, const FCloud& Cloud)
{
	Sky->CloudAmount = (float)Cloud.Amount;
	Sky->CloudBaseKm = (float)Cloud.BaseKm;
	Sky->CloudDepthKm = (float)Cloud.DepthKm;
	Sky->CloudCollar = (float)Cloud.Collar;
	Sky->CollarRadiusKm = (float)Cloud.RadiusKm;
	Sky->Haze = (float)Cloud.Haze;
	Sky->Apply();
}

bool US8KEmbedSubsystem::SetNamedCloud(const FString& Look, double Amount)
{
	// Names in messages, names in the sky controller, and the haze that goes with each.
	struct FNamed { const TCHAR* Message; const TCHAR* Controller; double Haze; };
	static const FNamed Named[] = {
		{ TEXT("clear"), TEXT("Clear"), 0.05 }, { TEXT("wisps"), TEXT("Wisps"), 0.1 }, { TEXT("collar"), TEXT("Collar"), 0.1 },
		{ TEXT("sea"), TEXT("Sea"), 0.3 }, { TEXT("closed-in"), TEXT("ClosedIn"), 1.0 } };
	AS8KSkyController* Sky = FindSky();
	for (const FNamed& Entry : Named)
	{
		if (Sky && Look == Entry.Message)
		{
			// The controller knows the heights for this peak. Ask it, then put back what is showing
			// so that UpdateCloud can ease from one to the other.
			const double Level = FMath::Clamp(Amount, 0.0, 1.0);
			if (!Sky->SetCloudLook(FName(Entry.Controller), (float)Level))
			{
				break;
			}
			CloudGoal = ReadCloud(Sky);
			CloudGoal.Haze = Entry.Haze;
			if (Level < 0.2)
			{
				CloudGoal.Amount *= Level / 0.2;   // the look's own least is still some cloud; 0 should be none
			}
			WriteCloud(Sky, CloudShown);
			UE_LOG(LogS8KEmbed, Display, TEXT("Cloud look %s at %.2f: amount %.2f, base %.2f km, depth %.2f km, collar %.1f, haze %.2f"),
				*Look, Level, CloudGoal.Amount, CloudGoal.BaseKm, CloudGoal.DepthKm, CloudGoal.Collar, CloudGoal.Haze);
			return true;
		}
	}
	return false;
}

void US8KEmbedSubsystem::ReadCloudLook(const TSharedPtr<FJsonObject>& Payload)
{
	using namespace S8KEmbedPrivate;
	LastCloudLook = Payload;
	const FString Look = ReadText(Payload, TEXT("look"));
	double Amount = 0.5;
	double BaseM = 0.0;
	double DepthM = 0.0;
	const bool bAmount = ReadNumber(Payload, TEXT("amount"), Amount);
	const bool bBase = ReadNumber(Payload, TEXT("baseM"), BaseM);
	const bool bDepth = ReadNumber(Payload, TEXT("depthM"), DepthM);
	if (Look.IsEmpty() && !bAmount && !bBase && !bDepth)
	{
		// An empty message hands the cloud back to the weather scenario, or to the level.
		bOwnCloud = false;
		CloudGoal = LevelCloud;
		ApplyWeather();
		return;
	}
	bOwnCloud = true;
	if (!SetNamedCloud(Look, Amount) && bAmount)
	{
		CloudGoal.Amount = FMath::Clamp(Amount, 0.0, 1.0);   // no look named: the amount as it is
	}
	if (bBase)
	{
		CloudGoal.BaseKm = FMath::Clamp(BaseM / 1000.0, 1.0, 12.0);
	}
	if (bDepth)
	{
		CloudGoal.DepthKm = FMath::Clamp(DepthM / 1000.0, 0.2, 6.0);
	}
}

void US8KEmbedSubsystem::UpdateCloud(float DeltaSeconds)
{
	AS8KSkyController* Sky = FindSky();
	if (!Sky)
	{
		return;
	}
	// Most of the way in two seconds, however fast the frames come.
	const double Share = 1.0 - FMath::Exp(-(double)DeltaSeconds / 0.8);
	bool bMoving = false;
	auto Ease = [&](double& Shown, double Goal)
	{
		if (Shown == Goal)
		{
			return;
		}
		bMoving = true;
		Shown = FMath::Abs(Goal - Shown) < 0.002 ? Goal : Shown + (Goal - Shown) * Share;
	};
	Ease(CloudShown.Amount, CloudGoal.Amount);
	Ease(CloudShown.BaseKm, CloudGoal.BaseKm);
	Ease(CloudShown.DepthKm, CloudGoal.DepthKm);
	Ease(CloudShown.Collar, CloudGoal.Collar);
	Ease(CloudShown.RadiusKm, CloudGoal.RadiusKm);
	Ease(CloudShown.Haze, CloudGoal.Haze);
	if (bMoving)
	{
		WriteCloud(Sky, CloudShown);
	}
}

// ---------------------------------------------------------------------------------------------
// Ground

FCollisionQueryParams US8KEmbedSubsystem::TerrainQuery() const
{
	FCollisionQueryParams Query;
	// Triangle by triangle: an imported mesh may have no simple collision shape.
	Query.bTraceComplex = true;
	for (const TWeakObjectPtr<AActor>& Item : Scenery)
	{
		if (Item.Get())
		{
			Query.AddIgnoredActor(Item.Get());
		}
	}
	if (const APlayerController* Player = GetPlayer())
	{
		Query.AddIgnoredActor(Player->GetPawn());
	}
	return Query;
}

bool US8KEmbedSubsystem::LandscapeHeight(double X, double Y, double& OutZ) const
{
	for (const TWeakObjectPtr<ALandscapeProxy>& Landscape : Landscapes)
	{
		if (const ALandscapeProxy* Proxy = Landscape.Get())
		{
			const TOptional<float> Height = Proxy->GetHeightAtLocation(FVector(X, Y, 0.0), EHeightfieldSource::Complex);
			if (Height.IsSet())
			{
				OutZ = Height.GetValue();
				return true;
			}
		}
	}
	return false;
}

bool US8KEmbedSubsystem::FindGround(double X, double Y, double& OutZ) const
{
	const bool bFound = LandscapeHeight(X, Y, OutZ);
	UWorld* World = LastWorld.Get();
	if (bFound && World)
	{
		// The icefall is a separate mesh above a lowered landscape. Use its top where it has collision.
		FHitResult Hit;
		if (World->LineTraceSingleByChannel(Hit, FVector(X, Y, OutZ + 20000.0), FVector(X, Y, OutZ + 10.0), ECC_Visibility, TerrainQuery()))
		{
			const UStaticMeshComponent* Mesh = Cast<UStaticMeshComponent>(Hit.GetComponent());
			if (Mesh && Mesh->GetStaticMesh() && Mesh->GetStaticMesh()->GetName().Contains(TEXT("Icefall")))
			{
				OutZ = Hit.ImpactPoint.Z;
			}
		}
	}
	return bFound;
}

void US8KEmbedSubsystem::DrapeAll()
{
	int32 Missing = 0;
	for (TArray<FS8KMapPoint>* List : { &RouteLine, &Waypoints, &Markers })
	{
		for (FS8KMapPoint& Point : *List)
		{
			if (Point.bOnGround)
			{
				continue;
			}
			Point.World = S8KEmbedMath::KmToWorld(Point.Km.X + OffsetKm.X, Point.Km.Y + OffsetKm.Y, 0.0);
			double Z = 0.0;
			Point.bOnGround = FindGround(Point.World.X, Point.World.Y, Z);
			Point.World.Z = Z + 800.0;   // 8 m clear of the ground, so that small dips do not swallow the line
			Missing += Point.bOnGround ? 0 : 1;
		}
	}
	--DrapeRetries;
	if (Missing == 0)
	{
		DrapeRetries = 0;
	}
	else if (DrapeRetries <= 0)
	{
		DrapeRetries = 0;
		UE_LOG(LogS8KEmbed, Warning, TEXT("%d points have no ground under them in this level and are not drawn"), Missing);
	}
}

void US8KEmbedSubsystem::ReadHazards(const TSharedPtr<FJsonObject>& Payload)
{
	Hazards = S8KEmbedHazards::Read(Payload);
	// "ready" or "working" given while the layer was off says nothing about the layer being on. A
	// failure is always worth saying: it can come from the page's Hazards tab.
	bHazardsHeard = AreHazardsWanted() || Hazards.Status == TEXT("failed");
	bHazardErrorSent = false;
	TellPageAboutHazards();
	for (FS8KHazardCell& Cell : Hazards.Cells)
	{
		// The web tool draws its outlines by the same limits; its tests read this line.
		Cell.Band = Cell.Level >= 0.8f ? 2 : (Cell.Level >= 0.5f ? 1 : 0);
	}
	// Which sides of each cell are the edge of an area: ground of one class and one band.
	auto KeyOf = [](int32 X, int32 Y) -> int64 { return (int64)X * 1000000 + Y; };
	TMap<int64, int32> Bands;
	for (const FS8KHazardCell& Cell : Hazards.Cells)
	{
		Bands.Add(KeyOf(Cell.GridX, Cell.GridY), Cell.Class * 10 + Cell.Band);
	}
	for (FS8KHazardCell& Cell : Hazards.Cells)
	{
		const int32 StepX[4] = { 0, 1, 0, -1 };
		const int32 StepY[4] = { -1, 0, 1, 0 };
		for (int32 Side = 0; Side < 4; ++Side)
		{
			const int32* Next = Bands.Find(KeyOf(Cell.GridX + StepX[Side], Cell.GridY + StepY[Side]));
			Cell.Edges |= (!Next || *Next != Cell.Class * 10 + Cell.Band) ? (1 << Side) : 0;
		}
	}
	SmoothHazardEdges();
	UE_LOG(LogS8KEmbed, Display, TEXT("%d of %d hazard cells read, %.0f m across, status '%s'"),
		Hazards.Cells.Num(), Hazards.Sent, Hazards.CellKm * 1000.0, *Hazards.Status);
}

void US8KEmbedSubsystem::SmoothHazardEdges()
{
	// Every grid corner that lies on the edge of an area is drawn towards its two neighbours along
	// that edge, three times over. That turns steps into slopes. Corners are shared between cells,
	// so no gaps open. No corner may move more than a quarter of a cell: without that limit a
	// single cell standing alone would shrink to a dot, and small areas matter as much as large.
	struct FCorner
	{
		FVector2D Start = FVector2D::ZeroVector;
		FVector2D Km = FVector2D::ZeroVector;
		TArray<int64> Along;
	};
	TMap<int64, FCorner> Corners;
	const int32 AddX[4] = { 0, 1, 1, 0 };
	const int32 AddY[4] = { 0, 0, 1, 1 };
	auto KeyOf = [&](const FS8KHazardCell& Cell, int32 c) -> int64
	{
		return (int64)(Cell.GridX + AddX[c]) * 1000000 + (Cell.GridY + AddY[c]);
	};
	const double Half = Hazards.CellKm * 0.5;
	for (const FS8KHazardCell& Cell : Hazards.Cells)
	{
		for (int32 c = 0; c < 4; ++c)
		{
			FCorner& Corner = Corners.FindOrAdd(KeyOf(Cell, c));
			Corner.Start = Cell.Km + FVector2D(AddX[c] ? Half : -Half, AddY[c] ? Half : -Half);
			Corner.Km = Corner.Start;
		}
	}
	for (const FS8KHazardCell& Cell : Hazards.Cells)
	{
		for (int32 Side = 0; Side < 4; ++Side)
		{
			if (Cell.Edges & (1 << Side))
			{
				const int64 A = KeyOf(Cell, Side);
				const int64 B = KeyOf(Cell, (Side + 1) % 4);
				Corners.FindOrAdd(A).Along.AddUnique(B);
				Corners.FindOrAdd(B).Along.AddUnique(A);
			}
		}
	}
	for (int32 Pass = 0; Pass < 3; ++Pass)
	{
		TMap<int64, FVector2D> Moved;
		for (const TPair<int64, FCorner>& Pair : Corners)
		{
			// Where more than two edges meet the corner stays, so that areas keep touching there.
			if (Pair.Value.Along.Num() == 2)
			{
				const FVector2D Middle = (Corners.FindChecked(Pair.Value.Along[0]).Km + Corners.FindChecked(Pair.Value.Along[1]).Km) * 0.5;
				const FVector2D Shift = (Pair.Value.Km + Middle) * 0.5 - Pair.Value.Start;
				const double Far = FVector2D::Distance(Shift, FVector2D::ZeroVector);
				const double Most = Hazards.CellKm * 0.25;
				Moved.Add(Pair.Key, Pair.Value.Start + (Far > Most ? Shift * (Most / Far) : Shift));
			}
		}
		for (const TPair<int64, FVector2D>& Pair : Moved)
		{
			Corners.FindChecked(Pair.Key).Km = Pair.Value;
		}
	}
	for (FS8KHazardCell& Cell : Hazards.Cells)
	{
		for (int32 c = 0; c < 4; ++c)
		{
			Cell.CornerKm[c] = Corners.FindChecked(KeyOf(Cell, c)).Km;
		}
	}
}

bool US8KEmbedSubsystem::AreHazardsWanted() const
{
	const TSharedPtr<FJsonValue> Value = Protocol.GetState(TEXT("layers"));
	return Value.IsValid() && Value->Type == EJson::Object && S8KEmbedPrivate::IsTrue(Value->AsObject(), TEXT("hazards"));
}

void US8KEmbedSubsystem::TellPageAboutHazards()
{
	// The page has its own words for hazard areas that cannot be seen; it needs to know.
	const FString Text = S8KEmbedHazards::ErrorFor(Hazards);
	if (Text.IsEmpty() || bHazardErrorSent)
	{
		return;
	}
	bHazardErrorSent = true;
	UE_LOG(LogS8KEmbed, Warning, TEXT("%s"), *Text);
	TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
	Payload->SetStringField(TEXT("code"), TEXT("hazard-cells"));
	Payload->SetStringField(TEXT("message"), Text);
	Protocol.Post(TEXT("error"), Payload);
}

ES8KHazardSay US8KEmbedSubsystem::GetHazardSay() const
{
	const double Waited = HazardsWantedAt == 0.0 ? 0.0 : FPlatformTime::Seconds() - HazardsWantedAt;
	return S8KEmbedHazards::Say(Hazards, AreHazardsWanted(), bHazardsHeard, Waited);
}

FString US8KEmbedSubsystem::GetUncheckedNote() const
{
	return S8KEmbedHazards::UncheckedNote(Hazards, GetHazardSay());
}

FString US8KEmbedSubsystem::GetHazardProblem() const
{
	const FString Failed = TEXT("Hazard areas could not be shown. This does not mean there is no hazard.");
	switch (GetHazardSay())
	{
	case ES8KHazardSay::Waiting:
		return TEXT("Hazard areas are not shown yet: waiting for the web tool.");
	case ES8KHazardSay::Drawing:
		return TEXT("Hazard areas are still being drawn.");
	case ES8KHazardSay::Failed:
	{
		const FString Why = !Hazards.Refusal.IsEmpty() ? Hazards.Refusal : Hazards.Reason;
		return Why.IsEmpty() ? Failed : Failed + TEXT(" Reason: ") + Why + TEXT(".");
	}
	case ES8KHazardSay::Partly:
		return FString::Printf(TEXT("%d of %d hazard cells could not be shown. This does not mean there is no hazard there."),
			Hazards.Unread + Hazards.OffGround, Hazards.Sent);
	case ES8KHazardSay::NoneQualifies:
		return TEXT("No ground here meets the slope limits. This does not mean there is no hazard.");
	default:
		return FString();
	}
}

void US8KEmbedSubsystem::UpdateHazards()
{
	APlayerController* Player = GetPlayer();
	UWorld* World = LastWorld.Get();
	if (!AreHazardsWanted())
	{
		bHazardsHeard = Hazards.Status == TEXT("failed");
		HazardsWantedAt = 0.0;
	}
	else if (HazardsWantedAt == 0.0)
	{
		HazardsWantedAt = FPlatformTime::Seconds();
	}
	if (Hazards.Cells.Num() == 0 || !Player || !World)
	{
		return;
	}
	// Lay them on the ground a share at a time, so that a large set does not stop the picture.
	for (int32 Done = 0; Done < 300 && !Hazards.IsLaid(); ++Done, ++Hazards.Laid)
	{
		FS8KHazardCell& Cell = Hazards.Cells[Hazards.Laid];
		Cell.bOnGround = true;
		for (int32 c = 0; c < 4; ++c)
		{
			Cell.Corner[c] = S8KEmbedMath::KmToWorld(Cell.CornerKm[c].X + OffsetKm.X, Cell.CornerKm[c].Y + OffsetKm.Y, 0.0);
			double Z = 0.0;
			Cell.bOnGround = LandscapeHeight(Cell.Corner[c].X, Cell.Corner[c].Y, Z) && Cell.bOnGround;
			Cell.Corner[c].Z = Z + 300.0;
		}
		Hazards.OffGround += Cell.bOnGround ? 0 : 1;
	}
	if (Hazards.IsLaid())
	{
		TellPageAboutHazards();
	}

	FVector Eye;
	FRotator Look;
	Player->GetPlayerViewPoint(Eye, Look);
	const FCollisionQueryParams Query = TerrainQuery();
	const int32 Count = FMath::Min(Hazards.Cells.Num(), 120);
	for (int32 i = 0; i < Count; ++i)
	{
		HazardSightCursor = (HazardSightCursor + 1) % Hazards.Cells.Num();
		FS8KHazardCell& Cell = Hazards.Cells[HazardSightCursor];
		if (Cell.bOnGround)
		{
			const FVector Middle = (Cell.Corner[0] + Cell.Corner[2]) * 0.5;
			FHitResult Hit;
			Cell.bInSight = !World->LineTraceSingleByChannel(Hit, Eye, Middle + (Eye - Middle).GetSafeNormal() * 3000.0, ECC_Visibility, Query);
		}
	}
}

void US8KEmbedSubsystem::UpdateSight()
{
	APlayerController* Player = GetPlayer();
	UWorld* World = LastWorld.Get();
	const int32 Total = RouteLine.Num() + Waypoints.Num() + Markers.Num();
	if (!Player || !World || Total == 0)
	{
		return;
	}
	FVector Eye;
	FRotator Look;
	Player->GetPlayerViewPoint(Eye, Look);
	const FCollisionQueryParams Query = TerrainQuery();
	// A share of the points each frame; labels and markers come round as often as the line.
	const int32 Count = FMath::Min(Total, 60);
	for (int32 i = 0; i < Count; ++i)
	{
		SightCursor = (SightCursor + 1) % Total;
		int32 Index = SightCursor;
		FS8KMapPoint* Point = nullptr;
		for (TArray<FS8KMapPoint>* List : { &RouteLine, &Waypoints, &Markers })
		{
			if (Index < List->Num())
			{
				Point = &(*List)[Index];
				break;
			}
			Index -= List->Num();
		}
		if (Point && Point->bOnGround)
		{
			// Stop short of the point, so that the slope it stands on does not count as in the way.
			const FVector ToEye = (Eye - Point->World).GetSafeNormal();
			FHitResult Hit;
			Point->bInSight = !World->LineTraceSingleByChannel(Hit, Eye, Point->World + ToEye * 3000.0 + FVector(0.0, 0.0, 1000.0), ECC_Visibility, Query);
		}
	}
}

// ---------------------------------------------------------------------------------------------
// View, mouse and camera

void US8KEmbedSubsystem::UpdateViewRect()
{
	UGameViewportClient* Viewport = GetGameInstance()->GetGameViewportClient();
	if (!Root.IsValid() || !Centre.IsValid() || Viewport->SplitscreenInfo.Num() == 0
		|| Viewport->SplitscreenInfo[ESplitScreenType::None].PlayerData.Num() == 0)
	{
		return;
	}
	const FGeometry& Outer = Root->GetTickSpaceGeometry();
	const FGeometry& Inner = Centre->GetTickSpaceGeometry();
	const FVector2D OuterSize(Outer.GetAbsoluteSize());
	const FVector2D InnerSize(Inner.GetAbsoluteSize());
	if (OuterSize.X < 1.0 || OuterSize.Y < 1.0 || InnerSize.X < 1.0 || InnerSize.Y < 1.0)
	{
		return;   // not laid out yet
	}
	const FVector2D Corner = FVector2D(Inner.GetAbsolutePosition()) - FVector2D(Outer.GetAbsolutePosition());
	ViewOrigin = FVector2D(Corner.X / OuterSize.X, Corner.Y / OuterSize.Y);
	ViewSize = FVector2D(InnerSize.X / OuterSize.X, InnerSize.Y / OuterSize.Y);

	// The engine reads this table every frame to decide where the (only) player's view goes.
	const bool bShrink = CVarS8KEmbedShrinkView.GetValueOnGameThread() != 0;
	Viewport->SplitscreenInfo[ESplitScreenType::None].PlayerData[0] = bShrink
		? FPerPlayerSplitscreenData((float)ViewSize.X, (float)ViewSize.Y, (float)ViewOrigin.X, (float)ViewOrigin.Y)
		: FPerPlayerSplitscreenData(1.0f, 1.0f, 0.0f, 0.0f);
}

void US8KEmbedSubsystem::UpdateInputMode()
{
	APlayerController* Player = GetPlayer();
	if (Player == InputSetFor.Get())
	{
		return;
	}
	InputSetFor = Player;
	// The cursor stays visible for the panels. Hold a mouse button over the 3D view to look round.
	Player->SetShowMouseCursor(true);
	FInputModeGameAndUI Mode;
	Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
	Mode.SetHideCursorDuringCapture(true);
	Player->SetInputMode(Mode);
}

void US8KEmbedSubsystem::UpdatePick(double Now)
{
	APlayerController* Player = GetPlayer();
	UWorld* World = LastWorld.Get();
	if (!Player || !World)
	{
		return;
	}
	if (Player->WasInputKeyJustPressed(EKeys::LeftMouseButton))
	{
		double X = 0.0;
		double Y = 0.0;
		bPressed = Player->GetMousePosition(X, Y);
		PressAt = FVector2D(X, Y);
		PressTime = Now;
		PressMoved = 0.0;
	}
	if (!bPressed)
	{
		return;
	}
	double DX = 0.0;
	double DY = 0.0;
	Player->GetInputMouseDelta(DX, DY);
	PressMoved += FMath::Abs(DX) + FMath::Abs(DY);
	if (Player->IsInputKeyDown(EKeys::LeftMouseButton) && !Player->WasInputKeyJustReleased(EKeys::LeftMouseButton))
	{
		return;
	}
	bPressed = false;
	// A short press that hardly moved is a pick; anything else was looking round.
	if (Now - PressTime > 0.4 || PressMoved > 0.5)
	{
		return;
	}

	if (CreditArea.IsInside(PressAt))
	{
		bCreditsOpen = !bCreditsOpen;
		return;
	}
	PickAt(PressAt);
}

bool US8KEmbedSubsystem::PickAt(const FVector2D& Pixel)
{
	APlayerController* Player = GetPlayer();
	UWorld* World = LastWorld.Get();
	if (!Player || !World)
	{
		return false;
	}
	FVector Start;
	FVector Direction;
	if (!Player->DeprojectScreenPositionToWorld((float)Pixel.X, (float)Pixel.Y, Start, Direction))
	{
		return false;
	}
	const FCollisionQueryParams Query = TerrainQuery();
	FHitResult Hit;
	double GroundZ = 0.0;
	if (!World->LineTraceSingleByChannel(Hit, Start, Start + Direction * 20000000.0, ECC_Visibility, Query))
	{
		ShowNotice(TEXT("No built terrain there. The far mountains are scenery and cannot be picked."));
		return false;
	}
	if (!FindGround(Hit.ImpactPoint.X, Hit.ImpactPoint.Y, GroundZ) || FMath::Abs(GroundZ - Hit.ImpactPoint.Z) > 10000.0)
	{
		ShowNotice(TEXT("That is background scenery, not the built terrain, so it cannot be picked."));
		return false;
	}
	const double XKm = Hit.ImpactPoint.X / 100000.0 - OffsetKm.X;
	const double YKm = -Hit.ImpactPoint.Y / 100000.0 - OffsetKm.Y;
	const double AltM = Hit.ImpactPoint.Z / 100.0;
	TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
	Payload->SetArrayField(TEXT("positionKm"), S8KEmbedPrivate::MakePair(XKm, YKm));
	Payload->SetNumberField(TEXT("altM"), FMath::RoundToDouble(AltM));
	Payload->SetNumberField(TEXT("button"), 0);
	Protocol.Post(TEXT("pick"), Payload);
	ShowNotice(FString::Printf(TEXT("Picked %.2f km east, %.2f km north, %d m on this viewer's terrain."), XKm, YKm, FMath::RoundToInt32(AltM)));
	return true;
}

bool US8KEmbedSubsystem::GoToViewpoint()
{
	const FViewpoint* View = Viewpoints.Find(StateText(TEXT("peakId")));
	APlayerController* Player = GetPlayer();
	APawn* Pawn = Player ? Player->GetPawn() : nullptr;
	if (!View || !Pawn)
	{
		return false;
	}
	Pawn->SetActorLocation(View->Eye, false, nullptr, ETeleportType::TeleportPhysics);
	Player->SetControlRotation(View->Look);
	LensFov = View->Fov;
	LensEye = View->Eye;
	UpdateLens();
	bPoseSent = false;   // this view is ours, so the panels need to be told
	return true;
}

void US8KEmbedSubsystem::UpdateLens()
{
	APlayerController* Player = GetPlayer();
	if (!Player || !Player->PlayerCameraManager || LensFov >= 90.0 || Flight.HasCamera())
	{
		return;
	}
	// A narrow lens is right for the starting view but hard to fly with, so it opens over the first
	// 3 km of travel. Coming back does not close it again.
	FVector Eye;
	FRotator Look;
	Player->GetPlayerViewPoint(Eye, Look);
	const double Share = FMath::Clamp(FVector::Dist(Eye, LensEye) / 300000.0, 0.0, 1.0);
	Player->PlayerCameraManager->SetFOV((float)FMath::Lerp(LensFov, 90.0, Share));
	if (Share >= 1.0)
	{
		LensFov = 90.0;
	}
}

double US8KEmbedSubsystem::PageFov(double UpDownDeg) const
{
	FVector2D Window(16.0, 9.0);
	if (const UGameViewportClient* Viewport = GetGameInstance()->GetGameViewportClient())
	{
		Viewport->GetViewportSize(Window);
	}
	const bool bShrink = CVarS8KEmbedShrinkView.GetValueOnGameThread() != 0;
	const double Wide = Window.X * (bShrink ? ViewSize.X : 1.0);
	const double High = Window.Y * (bShrink ? ViewSize.Y : 1.0);
	const double Across = S8KEmbedMath::AcrossFov(UpDownDeg, High > 1.0 ? Wide / High : 16.0 / 9.0);
	return FMath::Clamp(Across, 15.0, 120.0);
}

// ---------------------------------------------------------------------------------------------
// Flyovers. The notes at the bottom are drawn by the overlay whatever the camera does, so they
// stay on screen all through a flight; nothing here may hide them.

void US8KEmbedSubsystem::ReadFlight(const TSharedPtr<FJsonObject>& Payload)
{
	const FString Before = Flight.HasCamera() ? Flight.Id : FString();
	Flight.Receive(Payload);
	if (!Flight.HasCamera())
	{
		return;
	}
	if (Flight.PeakId != StateText(TEXT("peakId")) || LevelWatch.Status != ES8KLevelStatus::Ready)
	{
		Flight.Stop(TEXT("its mountain is not open"));
		return;
	}
	if (Flight.Id == Before)
	{
		return;
	}
	bOpening = false;
	bCameraWaiting = false;
	PrepareFlight();
	FlightHeld = 0.0;
	if (APlayerController* Player = GetPlayer())
	{
		Player->GetPlayerViewPoint(FlightFromEye, FlightFromLook);
		FlightFromFov = Player->PlayerCameraManager ? Player->PlayerCameraManager->GetFOVAngle() : 90.0;
		if (APawn* Pawn = Player->GetPawn())
		{
			if (UPawnMovementComponent* Move = Pawn->GetMovementComponent())
			{
				Move->StopMovementImmediately();
			}
		}
	}
}

void US8KEmbedSubsystem::PrepareFlight()
{
	// The page keeps its path clear of its own terrain. This viewer's is finer and in places over
	// 100 m higher, so the whole path is checked against it before the start.
	const double StepS = 0.25;
	const double ClearM = 100.0;
	const int32 Count = FMath::Clamp(FMath::CeilToInt32(Flight.Length() / StepS) + 1, 2, 14401);
	TArray<double> Need;
	double Most = 0.0;
	for (int32 i = 0; i < Count; ++i)
	{
		const FS8KPose Pose = Flight.At(FMath::Min(i * StepS, Flight.Length()));
		const FVector Eye = S8KEmbedMath::KmToWorld(Pose.V[0] + OffsetKm.X, Pose.V[1] + OffsetKm.Y, Pose.V[2]);
		double GroundZ = 0.0;
		const bool bGround = FindGround(Eye.X, Eye.Y, GroundZ);
		Need.Add(bGround ? FMath::Max(0.0, GroundZ / 100.0 + ClearM - Pose.V[2]) : 0.0);
		Most = FMath::Max(Most, Need.Last());
	}
	FlightLift = FS8KFlight::SmoothLift(Need, StepS, 4.0, Flight.bClosed);
	UE_LOG(LogS8KEmbed, Display, TEXT("Flight %s: %.1f s, lifted by up to %.0f m to clear the ground"), *Flight.Id, Flight.Length(), Most);
}

bool US8KEmbedSubsystem::IsViewTouched() const
{
	const APlayerController* Player = GetPlayer();
	if (!Player)
	{
		return false;
	}
	// The fly camera's own controls. Buttons and keys pressed over a panel go to the page.
	for (const FKey& Key : { EKeys::LeftMouseButton, EKeys::RightMouseButton, EKeys::W, EKeys::A, EKeys::S, EKeys::D,
		EKeys::E, EKeys::Q, EKeys::C, EKeys::SpaceBar, EKeys::MouseScrollUp, EKeys::MouseScrollDown })
	{
		if (Player->IsInputKeyDown(Key) || Player->WasInputKeyJustPressed(Key))
		{
			return true;
		}
	}
	return false;
}

void US8KEmbedSubsystem::UpdateFlight(double DeltaSeconds)
{
	APlayerController* Player = GetPlayer();
	APawn* Pawn = Player ? Player->GetPawn() : nullptr;
	if (Flight.HasCamera() && Pawn)
	{
		if (Flight.PeakId != StateText(TEXT("peakId")) || LevelWatch.Status != ES8KLevelStatus::Ready)
		{
			Flight.Stop(TEXT("another mountain was chosen"));
		}
		else if (IsViewTouched())
		{
			Flight.Stop(TEXT("user"));
		}
		else
		{
			Flight.Advance(DeltaSeconds);
			FlightHeld += DeltaSeconds;
			const FS8KPose Pose = Flight.At(Flight.T);
			const double Place = Flight.T / 0.25;
			const int32 Last = FlightLift.Num() - 1;
			const int32 Before = FMath::Clamp(FMath::FloorToInt32(Place), 0, Last);
			const double LiftM = FMath::Lerp(FlightLift[Before], FlightLift[FMath::Min(Before + 1, Last)], FMath::Clamp(Place - Before, 0.0, 1.0));
			FVector Eye = S8KEmbedMath::KmToWorld(Pose.V[0] + OffsetKm.X, Pose.V[1] + OffsetKm.Y, Pose.V[2] + LiftM);
			const FVector Target = S8KEmbedMath::KmToWorld(Pose.V[3] + OffsetKm.X, Pose.V[4] + OffsetKm.Y, Pose.V[5]);
			FRotator Look = (Target - Eye).Rotation();
			double Fov = PageFov(Flight.FovDeg);
			// From close by, glide onto the path; from far away that would be a rush through rock.
			const double GlideS = 1.5;
			if (FlightHeld < GlideS)
			{
				const double U = FlightHeld / GlideS;
				const double Share = U * U * (3.0 - 2.0 * U);
				Fov = FMath::Lerp(FlightFromFov, Fov, Share);
				if (FVector::Dist(FlightFromEye, Eye) < 300000.0)
				{
					Look = FMath::Lerp(FlightFromLook, Look, (float)Share);
					Eye = FMath::Lerp(FlightFromEye, Eye, Share);
				}
			}
			double GroundZ = 0.0;
			if (FindGround(Eye.X, Eye.Y, GroundZ))
			{
				Eye.Z = FMath::Max(Eye.Z, GroundZ + 1000.0);   // never closer than 10 m, whatever happens
				TestLowest = FMath::Min(TestLowest, (Eye.Z - GroundZ) / 100.0);
			}
			Pawn->SetActorLocation(Eye, false, nullptr, ETeleportType::TeleportPhysics);
			Player->SetControlRotation(Look);
			if (Player->PlayerCameraManager)
			{
				Player->PlayerCameraManager->SetFOV((float)Fov);
			}
			// Where it stops, the lens stays as it is and opens as the user flies on.
			LensFov = Fov;
			LensEye = Eye;
		}
	}
	if (Flight.TakeNews())
	{
		TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
		Payload->SetStringField(TEXT("id"), Flight.Id);
		Payload->SetNumberField(TEXT("t"), FMath::RoundToDouble(Flight.T * 100.0) / 100.0);
		Payload->SetStringField(TEXT("state"), Flight.State);
		if (!Flight.Reason.IsEmpty())
		{
			Payload->SetStringField(TEXT("reason"), Flight.Reason);
		}
		Protocol.Post(TEXT("flightAt"), Payload);
	}
}

void US8KEmbedSubsystem::ApplyCamera()
{
	using namespace S8KEmbedPrivate;
	bCameraWaiting = false;
	if (bOpening)
	{
		// The first camera after a new peak is the page's overview of the route, from too high up to
		// see cloud layers. Use this peak's own starting view where there is one.
		bOpening = false;
		if (GoToViewpoint())
		{
			return;
		}
	}
	const TSharedPtr<FJsonValue> Value = Protocol.GetState(TEXT("camera"));
	APlayerController* Player = GetPlayer();
	APawn* Pawn = Player ? Player->GetPawn() : nullptr;
	if (!Pawn || !Value.IsValid() || Value->Type != EJson::Object)
	{
		return;
	}
	const TSharedPtr<FJsonObject> Camera = Value->AsObject();
	FVector2D EyeKm;
	FVector2D TargetKm;
	double EyeAltM = 0.0;
	double TargetAltM = 0.0;
	if (!ReadPair(Camera, TEXT("positionKm"), EyeKm) || !ReadPair(Camera, TEXT("targetKm"), TargetKm)
		|| !ReadNumber(Camera, TEXT("altM"), EyeAltM) || !ReadNumber(Camera, TEXT("targetAltM"), TargetAltM))
	{
		return;
	}
	FVector Eye = S8KEmbedMath::KmToWorld(EyeKm.X + OffsetKm.X, EyeKm.Y + OffsetKm.Y, EyeAltM);
	const FVector Target = S8KEmbedMath::KmToWorld(TargetKm.X + OffsetKm.X, TargetKm.Y + OffsetKm.Y, TargetAltM);
	double GroundZ = 0.0;
	if (FindGround(Eye.X, Eye.Y, GroundZ))
	{
		Eye.Z = FMath::Max(Eye.Z, GroundZ + 300.0);   // the fly camera is a 2 m sphere
	}
	Pawn->SetActorLocation(Eye, false, nullptr, ETeleportType::TeleportPhysics);
	Player->SetControlRotation((Target - Eye).Rotation());
	LensFov = PageFov(38.0);
	LensEye = Eye;
	if (LensFov < 90.0)
	{
		UpdateLens();
	}
	else if (Player->PlayerCameraManager)
	{
		Player->PlayerCameraManager->SetFOV(90.0f);
	}
	// The page set this view, so there is nothing to tell it until the user moves.
	SentLocation = Eye;
	SentRotation = (Target - Eye).Rotation();
	bPoseSent = true;
	bCameraMoving = false;
	NextCameraAt = FPlatformTime::Seconds() + 0.3;
}

void US8KEmbedSubsystem::UpdateCamera(double Now)
{
	APlayerController* Player = GetPlayer();
	UWorld* World = LastWorld.Get();
	if (!Player || !World || Now < NextCameraAt || !Protocol.HasLivePage(Now))
	{
		return;
	}
	NextCameraAt = Now + 0.1;
	FVector Eye;
	FRotator Look;
	Player->GetPlayerViewPoint(Eye, Look);
	const bool bMoved = !bPoseSent || FVector::Dist(Eye, SentLocation) > 100.0 || !Look.Equals(SentRotation, 0.05);
	if (!bMoved && !bCameraMoving)
	{
		return;
	}
	bCameraMoving = bMoved;
	bPoseSent = true;
	SentLocation = Eye;
	SentRotation = Look;

	// The target is what the middle of the view rests on, or a point 5 km out when that is sky.
	const FVector Forward = Look.Vector();
	FVector Target = Eye + Forward * 500000.0;
	const FCollisionQueryParams Query = TerrainQuery();
	FHitResult Hit;
	if (World->LineTraceSingleByChannel(Hit, Eye, Eye + Forward * 6000000.0, ECC_Visibility, Query))
	{
		Target = Hit.ImpactPoint;
	}
	TSharedPtr<FJsonObject> Camera = MakeShared<FJsonObject>();
	Camera->SetArrayField(TEXT("positionKm"), S8KEmbedPrivate::MakePair(Eye.X / 100000.0 - OffsetKm.X, -Eye.Y / 100000.0 - OffsetKm.Y));
	Camera->SetNumberField(TEXT("altM"), Eye.Z / 100.0);
	Camera->SetArrayField(TEXT("targetKm"), S8KEmbedPrivate::MakePair(Target.X / 100000.0 - OffsetKm.X, -Target.Y / 100000.0 - OffsetKm.Y));
	Camera->SetNumberField(TEXT("targetAltM"), Target.Z / 100.0);
	Protocol.SendCameraChanged(Camera, bMoved);
}

// ---------------------------------------------------------------------------------------------
// Self-test: does what a user would do, one step at a time, and writes the results to the log

void US8KEmbedSubsystem::UpdateSelfTest(double Now)
{
	if (TestStep < 0)
	{
		return;
	}
	UWorld* World = LastWorld.Get();
	const AS8KSkyController* Sky = nullptr;
	for (TActorIterator<AS8KSkyController> It(World); It; ++It)
	{
		Sky = *It;
		break;
	}
	auto Report = [this](const TCHAR* What, bool bPass)
	{
		TestFailures += bPass ? 0 : 1;
		UE_LOG(LogS8KEmbed, Display, TEXT("SELF TEST %s: %s"), bPass ? TEXT("PASS") : TEXT("FAIL"), What);
	};
	auto ChoosePeak = [this](const TCHAR* PeakId)
	{
		// The page's own list, changed as a user would change it.
		const FString Script = FString::Printf(TEXT("{const s=document.getElementById('peak-select');if(s){s.value='%s';s.dispatchEvent(new Event('change',{bubbles:true}));}}"), PeakId);
		for (const FPanel& Panel : Panels)
		{
			Panel.Browser->ExecuteJavascript(Script);
		}
	};
	const bool bLive = Protocol.HasLivePage(Now);
	const bool bRoute = NotPlacedCount > 0 || Waypoints.Num() > 0;
	if (TestDeadline == 0.0)
	{
		TestDeadline = Now + 60.0;
	}
	const bool bLate = Now > TestDeadline;

	switch (TestStep)
	{
	case 0:
	{
		FDateTime Clock;
		const bool bReady = bLive && bRoute && FDateTime::ParseIso8601(*StateText(TEXT("now")), Clock);
		if (!bReady && !bLate)
		{
			return;
		}
		Report(TEXT("a panel is connected and has sent its clock and route"), bReady);
		if (!bReady)
		{
			TestStep = -1;
			return;
		}
		// The new time goes to the panels; they work out the sun and send it back.
		TestSunBefore = Sky ? Sky->SunElevationDeg : 0.0f;
		Protocol.SetLocalState(TEXT("now"), MakeShared<FJsonValueString>((Clock + FTimespan(3, 0, 0)).ToIso8601()), true);
		break;
	}
	case 1:
	{
		// The light itself, not only the figure: they have disagreed before.
		const bool bMoved = Sky && FMath::Abs(Sky->SunElevationDeg - TestSunBefore) > 1.0f
			&& FMath::Abs(Sky->SunLightPitchDeg - Sky->SunElevationDeg) < 1.0f;
		if (!bMoved && !bLate)
		{
			return;
		}
		UE_LOG(LogS8KEmbed, Display, TEXT("Sun height %.1f before, %.1f after moving the clock 3 hours; the light is at %.1f"),
			TestSunBefore, Sky ? Sky->SunElevationDeg : 0.0f, Sky ? Sky->SunLightPitchDeg : 0.0f);
		Report(TEXT("moving the clock moves the sun"), bMoved);

		FVector2D Window(1.0, 1.0);
		GetGameInstance()->GetGameViewportClient()->GetViewportSize(Window);
		bool bPicked = false;
		for (const double Down : { 0.5, 0.65, 0.8, 0.9 })
		{
			bPicked = bPicked || PickAt(FVector2D((ViewOrigin.X + ViewSize.X * 0.5) * Window.X, (ViewOrigin.Y + ViewSize.Y * Down) * Window.Y));
		}
		Report(TEXT("a pick finds the ground and is sent"), bPicked);
		ChoosePeak(TEXT("k2"));
		break;
	}
	case 2:
	{
		const bool bDone = CurrentLevel == TEXT("K2") && LevelWatch.Status == ES8KLevelStatus::Ready && bLive && bRoute && ShownPeakId == TEXT("k2");
		if (!bDone && !bLate)
		{
			return;
		}
		if (TestLook == -1)
		{
			Report(TEXT("choosing K2 in the panel opens its level, and the panels reconnect"), bDone);
			TestLook = -2;
			TestBegan = Now;
			bOwnCloud = SetNamedCloud(TEXT("collar"));   // the K2 photograph this look is taken from
			return;
		}
		if (TestLook == -2)
		{
			if (Now - TestBegan > 8.0)
			{
				SaveWindow(TEXT("k2-collar"));
				TestLook = -3;
				TestBegan = Now;
			}
			return;
		}
		if (Now - TestBegan < 1.5)
		{
			return;
		}
		ChoosePeak(TEXT("lhotse"));
		break;
	}
	case 3:
	{
		const bool bDone = CurrentLevel == TEXT("Everest") && LevelWatch.Status == ES8KLevelStatus::Ready && bLive && bRoute && ShownPeakId == TEXT("lhotse");
		if (!bDone && !bLate)
		{
			return;
		}
		Report(TEXT("choosing Lhotse opens the Everest level"), bDone);
		// The web tool may not mark any point as placed yet, so draw them all for this one check.
		CVarS8KEmbedDrawUnplaced->Set(1, ECVF_SetByConsole);
		ChoosePeak(TEXT("everest"));
		break;
	}
	case 4:
	{
		const bool bArrived = ShownPeakId == TEXT("everest") && RouteLine.Num() > 0 && Waypoints.Num() > 0 && DrapeRetries == 0;
		if (!bArrived && !bLate)
		{
			return;
		}
		int32 Total = 0;
		int32 OnGround = 0;
		int32 InSight = 0;
		for (const TArray<FS8KMapPoint>* List : { &RouteLine, &Waypoints })
		{
			for (const FS8KMapPoint& Point : *List)
			{
				++Total;
				OnGround += Point.bOnGround ? 1 : 0;
				InSight += Point.bInSight ? 1 : 0;
			}
		}
		UE_LOG(LogS8KEmbed, Display, TEXT("Route points: %d, on the ground %d, in sight %d"), Total, OnGround, InSight);
		Report(TEXT("every route point finds the ground"), bArrived && OnGround == Total);
		FRotator Look;
		GetPlayer()->GetPlayerViewPoint(TestStart, Look);
		TestBegan = Now;
		break;
	}
	case 5:
	{
		// Straight up, so that no slope can be in the way.
		APawn* Pawn = GetPlayer()->GetPawn();
		if (Pawn && Now - TestBegan < 2.0)
		{
			Pawn->AddMovementInput(FVector(0.0, 0.0, 1.0), 1.0f);
			return;
		}
		FVector Eye;
		FRotator Look;
		GetPlayer()->GetPlayerViewPoint(Eye, Look);
		UE_LOG(LogS8KEmbed, Display, TEXT("Flew %.0f m in 2 seconds"), FVector::Dist(Eye, TestStart) / 100.0);
		Report(TEXT("the camera flies with the panels open (movement only, not the keys)"), FVector::Dist(Eye, TestStart) > 10000.0);
		TestBegan = Now;
		TestLastFrame = Now;
		TestWorstFrame = 0.0;
		TestFrames = 0;
		break;
	}
	case 6:
	{
		++TestFrames;
		TestWorstFrame = FMath::Max(TestWorstFrame, Now - TestLastFrame);
		TestLastFrame = Now;
		if (Now - TestBegan < 10.0)
		{
			return;
		}
		// A measurement, not a pass or a fail.
		UE_LOG(LogS8KEmbed, Display, TEXT("Frame rate with the panels open: %.1f a second on average, slowest frame %.0f ms"),
			TestFrames / (Now - TestBegan), TestWorstFrame * 1000.0);
		TestLook = 0;
		TestFrames = 0;   // from here: 0 look not set, 1 waiting for its picture, 2 picture asked for
		TestBegan = Now;
		break;
	}
	case 7:
	{
		// Hazard areas: switch the layer on as a user would, wait for the cells, take a picture.
		if (TestFrames != 100)
		{
			TSharedPtr<FJsonObject> Layers = MakeShared<FJsonObject>();
			for (const TCHAR* Layer : { TEXT("route"), TEXT("tracks"), TEXT("camps"), TEXT("hazards") })
			{
				Layers->SetBoolField(Layer, true);
			}
			Layers->SetBoolField(TEXT("wind"), false);
			Protocol.SetLocalState(TEXT("layers"), MakeShared<FJsonValueObject>(Layers), true);
			GoToViewpoint();   // the flying test left the camera high up
			TestFrames = 100;
			TestBegan = 0.0;
			return;
		}
		if (TestBegan == 0.0)
		{
			const bool bLaid = Hazards.Cells.Num() > 0 && Hazards.IsLaid();
			if (!bLaid && !bLate)
			{
				return;
			}
			int32 OnGround = 0;
			for (const FS8KHazardCell& Cell : Hazards.Cells)
			{
				OnGround += Cell.bOnGround ? 1 : 0;
			}
			UE_LOG(LogS8KEmbed, Display, TEXT("Hazard cells: %d, on the ground %d"), Hazards.Cells.Num(), OnGround);
			Report(TEXT("hazard areas arrive and are laid on the ground"), bLaid && OnGround > 0);
			TestBegan = Now;
			TestLastFrame = Now;
			TestWorstFrame = 0.0;
			return;
		}
		TestWorstFrame = FMath::Max(TestWorstFrame, Now - TestLastFrame);
		TestLastFrame = Now;
		if (TestLook != -9 && Now - TestBegan > 4.0)
		{
			UE_LOG(LogS8KEmbed, Display, TEXT("Slowest frame with hazard areas showing: %.0f ms"), TestWorstFrame * 1000.0);
			SaveWindow(TEXT("hazards"));
			TestLook = -9;
		}
		if (Now - TestBegan < 5.5)
		{
			return;
		}
		TSharedPtr<FJsonObject> Layers = MakeShared<FJsonObject>();
		for (const TCHAR* Layer : { TEXT("route"), TEXT("tracks"), TEXT("camps") })
		{
			Layers->SetBoolField(Layer, true);
		}
		Layers->SetBoolField(TEXT("hazards"), false);
		Layers->SetBoolField(TEXT("wind"), false);
		Protocol.SetLocalState(TEXT("layers"), MakeShared<FJsonValueObject>(Layers), true);
		TestLook = 0;
		TestFrames = 0;   // from here: 0 look not set, 1 waiting for its picture, 2 picture asked for
		TestBegan = Now;
		GoToViewpoint();   // low enough to see the cloud layers
		break;
	}
	case 8:
	{
		// A picture of each cloud look, with the markers and notes, for the creative director.
		static const TCHAR* Looks[] = { TEXT("wisps"), TEXT("collar"), TEXT("sea"), TEXT("closed-in"), TEXT("clear") };
		if (TestFrames == 0)
		{
			bOwnCloud = SetNamedCloud(Looks[TestLook]);
			TestFrames = 1;
			TestBegan = Now;
			TestLastFrame = Now;
			TestWorstFrame = 0.0;
			return;
		}
		if (TestFrames == 1)
		{
			TestWorstFrame = FMath::Max(TestWorstFrame, Now - TestLastFrame);
			TestLastFrame = Now;
			if (Now - TestBegan > 8.0)
			{
				UE_LOG(LogS8KEmbed, Display, TEXT("Slowest frame while the cloud changed to %s: %.0f ms"), Looks[TestLook], TestWorstFrame * 1000.0);
				SaveWindow(Looks[TestLook]);
				TestFrames = 2;
				TestBegan = Now;
			}
			return;
		}
		if (Now - TestBegan < 1.5)
		{
			return;   // the picture is taken when the frame is drawn, so keep this look a little longer
		}
		TestFrames = 0;
		if (++TestLook < 5)
		{
			return;
		}
		TestFrames = 0;
		break;
	}
	case 9:
	{
		// The web tool's example flyover, six times as fast.
		if (TestFrames == 0)
		{
			FString Text;
			TSharedPtr<FJsonObject> Example;
			const FString File = FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectDir(), TEXT("../app/embed/flight-example.json")));
			if (FFileHelper::LoadFileToString(Text, *File) && FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Text), Example)
				&& Example.IsValid() && Example->HasTypedField<EJson::Object>(TEXT("payload")))
			{
				const TSharedPtr<FJsonObject> Payload = Example->GetObjectField(TEXT("payload"));
				Payload->SetNumberField(TEXT("speed"), 6.0);
				TestLowest = 100000.0;
				ReadFlight(Payload);
			}
			TestFrames = 1;
			TestBegan = Now;
			TestLastFrame = Now;
			TestWorstFrame = 0.0;
			return;
		}
		TestWorstFrame = FMath::Max(TestWorstFrame, Now - TestLastFrame);
		TestLastFrame = Now;
		if (TestFrames == 1 && Now - TestBegan > 5.0)
		{
			SaveWindow(TEXT("flight"));   // the notes have to be in this picture
			TestFrames = 2;
		}
		if (Flight.HasCamera() && Now - TestBegan < 30.0)
		{
			return;
		}
		UE_LOG(LogS8KEmbed, Display, TEXT("Flight: %s %s, lowest %.0f m above the ground, slowest frame %.0f ms"),
			*Flight.State, *Flight.Reason, TestLowest, TestWorstFrame * 1000.0);
		Report(TEXT("a flyover plays to its end, clear of the ground"), Flight.State == TEXT("ended") && TestLowest > 90.0);
		CVarS8KEmbedDrawUnplaced->Set(0, ECVF_SetByConsole);
		ReloadPanels();   // brings the route back under the normal rule
		UE_LOG(LogS8KEmbed, Display, TEXT("SELF TEST finished, %d failed"), TestFailures);
		TestStep = -1;
		return;
	}
	default:
		TestStep = -1;
		return;
	}
	++TestStep;
	TestDeadline = Now + 240.0;   // a level can take minutes to load the first time
}

void US8KEmbedSubsystem::SaveWindow(const TCHAR* Name) const
{
	const FString File = FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("S8K"))) + (bOverlay ? TEXT("/overlay-") : TEXT("/embed-")) + Name + TEXT(".png");
	FScreenshotRequest::RequestScreenshot(File, true, false);
	UE_LOG(LogS8KEmbed, Display, TEXT("Picture asked for: %s"), *File);
}

// ---------------------------------------------------------------------------------------------
// Transparency test: can a web page float over the 3D view? (Tests/embed/glass-test.html)

void US8KEmbedSubsystem::OpenGlassTest()
{
	FString BaseUrl = TEXT("http://127.0.0.1:8000/summit8000/");
	FParse::Value(FCommandLine::Get(), TEXT("S8KWebUrl="), BaseUrl);

	// Behind each of the page's panels: a white part, a black part, and the 3D view left clear.
	// The second row also has Slate's background blur between that and the page.
	const FSlateBrush* White = FCoreStyle::Get().GetBrush("GenericWhiteBox");
	auto Row = [White](bool bBlur) -> TSharedRef<SWidget>
	{
		TSharedRef<SHorizontalBox> Line = SNew(SHorizontalBox);
		Line->AddSlot().FillWidth(5.0f);
		for (int32 i = 0; i < 4; ++i)
		{
			TSharedRef<SHorizontalBox> Cell = SNew(SHorizontalBox);
			Cell->AddSlot().FillWidth(1.0f)[SNew(SImage).Image(White).ColorAndOpacity(FLinearColor::White)];
			Cell->AddSlot().FillWidth(1.0f)[SNew(SImage).Image(White).ColorAndOpacity(FLinearColor::Black)];
			Cell->AddSlot().FillWidth(1.0f);
			TSharedRef<SOverlay> Stack = SNew(SOverlay);
			Stack->AddSlot()[Cell];
			if (bBlur)
			{
				Stack->AddSlot()[SNew(SBackgroundBlur).BlurStrength(20.0f).CornerRadius(FVector4(18.0, 18.0, 18.0, 18.0))];
			}
			Line->AddSlot().FillWidth(20.0f)[Stack];
			Line->AddSlot().FillWidth(i < 3 ? 3.0f : 6.0f);
		}
		return Line;
	};
	TSharedRef<SVerticalBox> Backdrop = SNew(SVerticalBox);
	Backdrop->SetVisibility(EVisibility::HitTestInvisible);
	Backdrop->AddSlot().FillHeight(20.0f);
	Backdrop->AddSlot().FillHeight(18.0f)[Row(false)];
	Backdrop->AddSlot().FillHeight(12.0f);
	Backdrop->AddSlot().FillHeight(18.0f)[Row(true)];
	Backdrop->AddSlot().FillHeight(32.0f);

	US8KEmbedBridge* Bridge = NewObject<US8KEmbedBridge>(this);
	Bridge->OnMessage = [this](const FString& Text, int32 From)
	{
		TSharedPtr<FJsonObject> Message;
		if (!FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Text), Message) || !Message.IsValid()
			|| !Message->HasTypedField<EJson::Array>(TEXT("areas")))
		{
			return;
		}
		UE_LOG(LogS8KEmbed, Display, TEXT("GLASS page: %s"), *Text.Left(1000));
		GlassAreas.Reset();
		for (const TSharedPtr<FJsonValue>& Entry : Message->GetArrayField(TEXT("areas")))
		{
			if (Entry->Type == EJson::Array && Entry->AsArray().Num() == 4)
			{
				const TArray<TSharedPtr<FJsonValue>>& N = Entry->AsArray();
				const FVector2D Corner(N[0]->AsNumber(), N[1]->AsNumber());
				GlassAreas.Add(FBox2D(Corner, Corner + FVector2D(N[2]->AsNumber(), N[3]->AsNumber())));
			}
		}
		GlassShotAt = FPlatformTime::Seconds() + 8.0;
	};
	Bridges.Add(Bridge);

	Glass = SNew(SWebBrowser)
		.InitialURL(BaseUrl + TEXT("unreal/Tests/embed/glass-test.html"))
		.ShowControls(false)
		.ShowAddressBar(false)
		.ShowErrorMessage(false)
		.ShowInitialThrobber(false)
		.SupportsTransparency(true)
		.BrowserFrameRate(30)
		.BackgroundColor(FColor(0, 0, 0, 0))
		.OnConsoleMessage_Lambda([](const FString& Message, const FString& Source, int32 Line, EWebBrowserConsoleLogSeverity Severity)
		{
			UE_LOG(LogS8KEmbed, Display, TEXT("[glass page] %s"), *Message);
		});
	Glass->BindUObject(TEXT("summit8000"), Bridge, true);
	Glass->SetVisibility(EVisibility::HitTestInvisible);
	GlassBackdrop = Backdrop;
	UGameViewportClient* Viewport = GetGameInstance()->GetGameViewportClient();
	Viewport->AddViewportWidgetContent(Backdrop, 5);
	Viewport->AddViewportWidgetContent(Glass.ToSharedRef(), 11);
}

void US8KEmbedSubsystem::UpdateGlassTest(double Now)
{
	if (!Glass.IsValid())
	{
		return;
	}
	// A browser widget takes every click on its rectangle, clear or not. So it is only made
	// clickable while the cursor is over one of the page's solid areas.
	const FGeometry& Sheet = Glass->GetTickSpaceGeometry();
	const FVector2D Size(Sheet.GetLocalSize());
	const FVector2D Cursor(Sheet.AbsoluteToLocal(FSlateApplication::Get().GetCursorPos()));
	if (bOverlay)
	{
		DrawBlur(Size);
	}
	// While a button is held the answer stays as it was, so that a drag begun on a slider or in
	// the 3D view is not cut off at a panel's edge.
	if (FSlateApplication::Get().GetPressedMouseButtons().Num() > 0)
	{
		return;
	}
	bool bOver = false;
	if (Size.X > 1.0 && Size.Y > 1.0)
	{
		for (const FBox2D& Area : GlassAreas)
		{
			bOver = bOver || Area.IsInside(FVector2D(Cursor.X / Size.X, Cursor.Y / Size.Y));
		}
	}
	Glass->SetVisibility(bOver ? EVisibility::Visible : EVisibility::HitTestInvisible);
	if (GlassShotAt > 0.0 && Now > GlassShotAt)
	{
		GlassShotAt = 0.0;
		SaveWindow(TEXT("glass"));
	}
}

// ---------------------------------------------------------------------------------------------
// Overlay layout: one see-through page, with blur drawn here under the glass it reports

void US8KEmbedSubsystem::ReadGlassRects(const TSharedPtr<FJsonObject>& Payload)
{
	using namespace S8KEmbedPrivate;
	double Width = 0.0;
	double Height = 0.0;
	if (!ReadNumber(Payload, TEXT("windowWidth"), Width) || !ReadNumber(Payload, TEXT("windowHeight"), Height)
		|| Width < 1.0 || Height < 1.0 || !Payload->HasTypedField<EJson::Array>(TEXT("rects")))
	{
		return;
	}
	const TArray<TSharedPtr<FJsonValue>>& Rects = Payload->GetArrayField(TEXT("rects"));
	if (Rects.Num() > 32)
	{
		UE_LOG(LogS8KEmbed, Warning, TEXT("glassRects with %d rectangles ignored; the limit is 32"), Rects.Num());
		return;
	}
	Panes.Reset();
	GlassAreas.Reset();
	for (const TSharedPtr<FJsonValue>& Entry : Rects)
	{
		const TSharedPtr<FJsonObject> Rect = Entry->Type == EJson::Object ? Entry->AsObject() : nullptr;
		double X = 0.0;
		double Y = 0.0;
		double W = 0.0;
		double H = 0.0;
		double Radius = 0.0;
		if (!ReadNumber(Rect, TEXT("x"), X) || !ReadNumber(Rect, TEXT("y"), Y)
			|| !ReadNumber(Rect, TEXT("width"), W) || !ReadNumber(Rect, TEXT("height"), H) || W <= 0.0 || H <= 0.0)
		{
			continue;
		}
		ReadNumber(Rect, TEXT("radius"), Radius);
		FGlassPane Pane;
		Pane.Area = FBox2D(FVector2D(X / Width, Y / Height), FVector2D((X + W) / Width, (Y + H) / Height));
		Pane.Radius = FMath::Clamp(Radius, 0.0, FMath::Min(W, H) * 0.5) / Width;
		Pane.bBlur = IsTrue(Rect, TEXT("blur"));
		Panes.Add(Pane);
		GlassAreas.Add(Pane.Area);
	}
	double NotesX = 0.0;
	double NotesY = 0.0;
	if (Payload->HasTypedField<EJson::Object>(TEXT("notes"))
		&& ReadNumber(Payload->GetObjectField(TEXT("notes")), TEXT("x"), NotesX)
		&& ReadNumber(Payload->GetObjectField(TEXT("notes")), TEXT("y"), NotesY))
	{
		// The overlay keeps a margin of 10 of its own round the notes; the page has already allowed for
		// one, so take it off again.
		NotesCorner = FVector2D(FMath::Clamp((NotesX - 10.0) / Width, 0.0, 1.0), FMath::Clamp((NotesY + 10.0) / Height, 0.0, 1.0));
	}
	bPanesKnown = true;
	bPanesChanged = true;
}

void US8KEmbedSubsystem::ReadViewportRect(const TSharedPtr<FJsonObject>& Payload)
{
	using namespace S8KEmbedPrivate;
	double X = 0.0;
	double Y = 0.0;
	double W = 0.0;
	double H = 0.0;
	double Width = 0.0;
	double Height = 0.0;
	// Used until the page sends glassRects: everything outside its clear area is page.
	if (!bOverlay || bPanesKnown || !ReadNumber(Payload, TEXT("x"), X) || !ReadNumber(Payload, TEXT("y"), Y)
		|| !ReadNumber(Payload, TEXT("width"), W) || !ReadNumber(Payload, TEXT("height"), H)
		|| !ReadNumber(Payload, TEXT("windowWidth"), Width) || !ReadNumber(Payload, TEXT("windowHeight"), Height)
		|| Width < 1.0 || Height < 1.0)
	{
		return;
	}
	const double L = X / Width;
	const double T = Y / Height;
	const double R = (X + W) / Width;
	const double B = (Y + H) / Height;
	GlassAreas.Reset();
	if (!IsTrue(Payload, TEXT("visible")))
	{
		GlassAreas.Add(FBox2D(FVector2D(0.0, 0.0), FVector2D(1.0, 1.0)));
		return;
	}
	GlassAreas.Add(FBox2D(FVector2D(0.0, 0.0), FVector2D(1.0, T)));
	GlassAreas.Add(FBox2D(FVector2D(0.0, B), FVector2D(1.0, 1.0)));
	GlassAreas.Add(FBox2D(FVector2D(0.0, T), FVector2D(L, B)));
	GlassAreas.Add(FBox2D(FVector2D(R, T), FVector2D(1.0, B)));
	NotesCorner = FVector2D(L, B);
}

void US8KEmbedSubsystem::DrawBlur(const FVector2D& Size)
{
	if (!BlurCanvas.IsValid() || Size.X < 1.0 || Size.Y < 1.0 || (!bPanesChanged && Size.Equals(PanesDrawnFor, 0.5)))
	{
		return;
	}
	bPanesChanged = false;
	PanesDrawnFor = Size;
	BlurCanvas->ClearChildren();
	for (const FGlassPane& Pane : Panes)
	{
		if (!Pane.bBlur)
		{
			continue;
		}
		const double Radius = Pane.Radius * Size.X;
		BlurCanvas->AddSlot()
			.Position(FVector2D(Pane.Area.Min.X * Size.X, Pane.Area.Min.Y * Size.Y))
			.Size(FVector2D((Pane.Area.Max.X - Pane.Area.Min.X) * Size.X, (Pane.Area.Max.Y - Pane.Area.Min.Y) * Size.Y))
			[
				SNew(SBackgroundBlur).BlurStrength(24.0f).CornerRadius(FVector4(Radius, Radius, Radius, Radius))
			];
	}
}
