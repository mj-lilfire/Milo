#pragma once

#include "CoreMinimal.h"
#include "CollisionQueryParams.h"
#include "Containers/Ticker.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "S8KEmbedFlight.h"
#include "S8KEmbedHazards.h"
#include "S8KEmbedLevel.h"
#include "S8KEmbedMath.h"
#include "S8KEmbedProtocol.h"
#include "S8KEmbedSubsystem.generated.h"

class AActor;
class ALandscapeProxy;
class APlayerController;
class AS8KSkyController;
class IConsoleObject;
class SCanvas;
class SWebBrowser;
class SWidget;
class US8KEmbedBridge;
class UWorld;

/** Something to draw on the ground: a route waypoint or a team marker. */
struct FS8KMapPoint
{
	FString Label;
	FVector2D Km = FVector2D::ZeroVector;
	FVector World = FVector::ZeroVector;
	bool bOnGround = false;
	/** False while a line from the camera to the point is blocked by terrain. */
	bool bInSight = true;
	bool bMarker = false;
	/** Marker only: the position is dead-reckoned, not a reported fix. */
	bool bEstimated = false;
	bool bSelected = false;
	bool bSummit = false;
	/** Waypoint only: a named feature such as a step or a col, not a camp. Shown from close by only. */
	bool bFeature = false;
	/** Line only: a new piece starts here, not joined to the point before. */
	bool bStartsPiece = false;
	/** Line only: not a mapped line, so it must not look like the route. */
	bool bSchematic = false;
	/** Waypoint only: placed by reasoning from other sources rather than from a stated position. */
	bool bDerived = false;
};

/**
 * The combined app: docks web tool panels (summit8000/index.html?embed=panel) around the 3D view
 * and joins the two with the bridge protocol in unreal/BRIDGE.md.
 *
 * It does nothing unless asked: start with -S8KEmbed, or type s8k.Embed.Open in the console.
 *   -S8KPanels=right+top                            which edges get a panel (left, right, top, bottom)
 *   -S8KPanels=overlay                              one see-through page over the whole window instead
 *   -S8KEmbedSelfTest                               try the main functions and log PASS or FAIL for each
 *   -S8KStartLive                                   open the page on the mountain, not on the globe
 *   -S8KGlassTest                                   show the transparency test page instead of the panels
 *   -S8KWebUrl=http://127.0.0.1:8000/summit8000/    where the web tool is served
 *
 * Written without access to Unreal. See unreal/EMBED.md for what has been compiled and checked.
 */
UCLASS()
class US8KEmbedSubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;

	void OpenPanels();
	void ClosePanels();
	void ReloadPanels();

	// Read by the map overlay when it paints.
	const FS8KLevelWatch& GetLevel() const { return LevelWatch; }
	/** The page has said that no route is chosen: no line and no camps. */
	bool IsRouteOff() const { return IsNoneChosen(TEXT("routeId")); }
	const TArray<FS8KMapPoint>& GetRouteLine() const { return RouteLine; }
	const TArray<FS8KMapPoint>& GetWaypoints() const { return Waypoints; }
	const TArray<FS8KMapPoint>& GetMarkers() const { return Markers; }
	const TArray<FS8KHazardCell>& GetHazards() const { return Hazards.Cells; }
	bool HasHazardClasses() const { return Hazards.bClasses; }
	/** The overlay layout has long lines and little room, so its notes are a size smaller. */
	bool IsOverlay() const { return bOverlay; }
	/** The page's own areas over the view, as fractions of it. Only once the page has said where they are. */
	TArray<FBox2D> GetPageAreas() const { return bOverlay && bPanesKnown ? GlassAreas : TArray<FBox2D>(); }
	/** How many of the last notes open the details when clicked. */
	int32 GetClickableNotes() const
	{
		return AreHazardsOnShow() ? (bOverlay ? 2 : 3) + (GetUncheckedNote().IsEmpty() ? 0 : 1) : 1;
	}
	bool IsLayerOn(const TCHAR* Layer) const;
	/** Three lines in normal use; the last is the short credit. Clicking it adds the full credits above. */
	TArray<FString> GetCaptions() const;
	/** The overlay says where it drew the credit line, in window pixels, so that a click on it can be told from a pick. */
	void SetCreditArea(const FBox2D& Area) const { CreditArea = Area; }
	/** Where the notes start, as a fraction of the 3D view: their bottom left corner. */
	FVector2D GetNotesCorner() const { return NotesCorner; }
	/** Where the 3D view sits in the window, as fractions of its size. */
	FVector2D GetViewOrigin() const { return ViewOrigin; }
	FVector2D GetViewSize() const { return ViewSize; }
	APlayerController* GetPlayer() const;

private:
	struct FPanel
	{
		FString Edge;
		FString Url;
		TSharedPtr<SWebBrowser> Browser;
		/** Time to try the page again after a failed load; 0 when there is nothing to retry. */
		double RetryAt = 0.0;
	};

	FS8KEmbedProtocol Protocol;
	TArray<FPanel> Panels;

	UPROPERTY(Transient)
	TArray<TObjectPtr<US8KEmbedBridge>> Bridges;

	TSharedPtr<SWidget> Root;
	TSharedPtr<SWidget> Centre;
	TArray<TPair<FString, int32>> Inbox;
	FTSTicker::FDelegateHandle TickHandle;
	TArray<IConsoleObject*> ConsoleCommands;

	bool bWanted = false;
	bool bOpen = false;

	// Peaks and levels
	TArray<S8KEmbedMath::FPeak> Peaks;
	TWeakObjectPtr<UWorld> LastWorld;
	FString CurrentLevel;
	/** The peak whose route and markers are held below. */
	FString ShownPeakId;
	FString PendingLevel;
	FS8KLevelWatch LevelWatch;
	double LastFrameAt = 0.0;
	int32 PendingLevelTicks = 0;
	int32 SettleTicks = 0;
	/** Add to a message's kilometres to get this level's. Not zero only for Lhotse in Everest's level. */
	FVector2D OffsetKm = FVector2D::ZeroVector;

	// Scene
	TArray<FS8KMapPoint> RouteLine;
	TArray<FS8KMapPoint> Waypoints;
	TArray<FS8KMapPoint> Markers;
	FString RouteBasis;
	FString RouteAttribution;
	bool bHasSchematic = false;
	/** Credits the terrain and imagery need wherever they are shown: unreal/embed-credits.json. */
	FString CreditLine;
	TArray<FString> Credits;
	bool bCreditsOpen = false;
	mutable FBox2D CreditArea = FBox2D(FVector2D::ZeroVector, FVector2D::ZeroVector);
	TMap<FString, FString> SnowDates;
	bool bRouteKnown = false;
	int32 NotPlacedCount = 0;
	int32 CampsNotPlaced = 0;
	bool bSampleKnown = false;
	bool bSampleMarkers = false;
	bool bLineNotPlaced = false;
	FS8KHazardSet Hazards;
	/** The set came since the layer was last switched on, or reports a failure. */
	bool bHazardsHeard = false;
	bool bHazardErrorSent = false;
	/** Since when the layer has been on, for this peak and level. 0 when it is off. */
	double HazardsWantedAt = 0.0;
	int32 HazardSightCursor = 0;
	TArray<TWeakObjectPtr<ALandscapeProxy>> Landscapes;
	/** Meshes a terrain trace passes through. */
	TArray<TWeakObjectPtr<AActor>> Scenery;
	int32 DrapeRetries = 0;
	double NextDrapeAt = 0.0;
	int32 SightCursor = 0;

	// View and input
	FVector2D ViewOrigin = FVector2D::ZeroVector;
	FVector2D ViewSize = FVector2D(1.0, 1.0);
	TWeakObjectPtr<APlayerController> InputSetFor;
	bool bCameraWaiting = false;
	/** Starting views by peak id: location in cm, then yaw and pitch. From unreal/embed-viewpoints.json. */
	struct FViewpoint
	{
		FVector Eye = FVector::ZeroVector;
		FRotator Look = FRotator::ZeroRotator;
		double Fov = 90.0;
	};
	TMap<FString, FViewpoint> Viewpoints;
	/** True from choosing a peak until its starting view is settled: the page's own overview is then set aside. */
	bool bOpening = true;
	double OpeningUntil = 0.0;
	/** The narrow lens of the starting view, and where it was taken from. 90 when it is not in use. */
	double LensFov = 90.0;
	FVector LensEye = FVector::ZeroVector;

	// A flyover sent by the page
	FS8KFlight Flight;
	/** Metres to lift the path, every quarter of a second along it, to clear this level's own ground. */
	TArray<double> FlightLift;
	/** Seconds since it took the camera, and what the camera was doing then. */
	double FlightHeld = 0.0;
	FVector FlightFromEye = FVector::ZeroVector;
	FRotator FlightFromLook = FRotator::ZeroRotator;
	double FlightFromFov = 90.0;
	double TestLowest = 0.0;
	bool bPressed = false;
	FVector2D PressAt = FVector2D::ZeroVector;
	double PressTime = 0.0;
	double PressMoved = 0.0;
	FVector SentLocation = FVector::ZeroVector;
	FRotator SentRotation = FRotator::ZeroRotator;
	bool bPoseSent = false;
	bool bCameraMoving = false;
	double NextCameraAt = 0.0;

	// -S8KEmbedSelfTest: -1 is off
	int32 TestStep = -1;
	double TestDeadline = 0.0;
	int32 TestFailures = 0;
	float TestSunBefore = 0.0f;
	FVector TestStart = FVector::ZeroVector;
	double TestBegan = 0.0;
	double TestLastFrame = 0.0;
	double TestWorstFrame = 0.0;
	int32 TestFrames = 0;
	int32 TestLook = -1;

	// -S8KGlassTest: a see-through page over the whole window, instead of docked panels
	bool bGlassTest = false;
	TSharedPtr<SWebBrowser> Glass;
	TSharedPtr<SWidget> GlassBackdrop;
	/** The page's solid areas, as fractions of the window. */
	TArray<FBox2D> GlassAreas;

	// -S8KPanels=overlay
	struct FGlassPane
	{
		FBox2D Area = FBox2D(FVector2D::ZeroVector, FVector2D::ZeroVector);
		/** As a fraction of the window's width. */
		double Radius = 0.0;
		bool bBlur = false;
	};
	bool bOverlay = false;
	TSharedPtr<SCanvas> BlurCanvas;
	TArray<FGlassPane> Panes;
	bool bPanesKnown = false;
	bool bPanesChanged = false;
	FVector2D PanesDrawnFor = FVector2D::ZeroVector;
	FVector2D NotesCorner = FVector2D(0.0, 1.0);

	// Cloud. The goal is what was asked for; what is shown moves towards it over a few seconds.
	struct FCloud
	{
		double Amount = 0.0;
		double BaseKm = 3.6;
		double DepthKm = 1.6;
		double Collar = 0.0;
		double RadiusKm = 7.0;
		double Haze = 0.3;
	};
	FCloud LevelCloud;
	FCloud CloudShown;
	FCloud CloudGoal;
	/** Set by the page's cloud controls; the weather scenario then leaves cloud alone until one is chosen again. */
	bool bOwnCloud = false;
	TSharedPtr<FJsonObject> LastCloudLook;

	double GlassShotAt = 0.0;

	/** -S8KOtherPort: the launcher could not have its usual port. Said once, when the first level is up. */
	bool bSayOtherPort = false;
	FString Notice;
	double NoticeUntil = 0.0;

	bool Tick(float DeltaSeconds);
	void LoadPeaks();
	const S8KEmbedMath::FPeak* FindPeak(const FString& Id) const;
	void ShowNotice(const FString& Text, double Seconds = 8.0);

	// Pages
	void SendToPanels(const FString& JsonText, int32 ExceptPanel);
	void OnPageLoadFailed(int32 Index);
	void OnPageLoaded(int32 Index);

	// Messages
	void OnStateChanged(const TArray<FString>& Keys);
	void OnScene(const FString& Type, const TSharedPtr<FJsonObject>& Payload);
	void AddLine(const TArray<TSharedPtr<FJsonValue>>& Points, bool bSchematic);
	void ReadRoute(const TSharedPtr<FJsonObject>& Payload);
	void ReadMarkers(const TSharedPtr<FJsonObject>& Payload);
	void ClearScene();

	// World
	void OnNewWorld(UWorld* World);
	void OnPeakChosen(const FString& PeakId);
	void UpdateOffset(const FString& PeakId);
	void ApplySun();
	void ApplyWeather();
	void ReadCloudLook(const TSharedPtr<FJsonObject>& Payload);
	/** clear, wisps, collar, sea or closed-in. Amount 0 is none, 0.5 the look as designed, 1 the most. */
	bool SetNamedCloud(const FString& Look, double Amount = 0.5);
	AS8KSkyController* FindSky() const;
	bool IsNightLightOn() const;
	static FCloud ReadCloud(const AS8KSkyController* Sky);
	static void WriteCloud(AS8KSkyController* Sky, const FCloud& Cloud);
	void UpdateCloud(float DeltaSeconds);
	void ApplyCamera();
	FCollisionQueryParams TerrainQuery() const;
	bool GoToViewpoint();
	void UpdateLens();
	/** The page's views and flights are made for a lens of 38 degrees up and down. */
	double PageFov(double UpDownDeg) const;
	void ReadFlight(const TSharedPtr<FJsonObject>& Payload);
	void PrepareFlight();
	void UpdateFlight(double DeltaSeconds);
	bool IsViewTouched() const;
	void SmoothHazardEdges();
	void ReadHazards(const TSharedPtr<FJsonObject>& Payload);
	void UpdateHazards();
	bool AreHazardsWanted() const;
	/**
	 * The layer is on, or there are areas to draw: the two warning lines are shown either way. The
	 * page's Hazards tab sends its own areas whether or not the layer is on, and an empty set when
	 * nothing is to be shown, so whatever has been sent is drawn.
	 */
	bool AreHazardsOnShow() const { return AreHazardsWanted() || Hazards.Cells.Num() > 0; }
	/** What to say when hazard areas are switched on and not all of them can be seen; empty when all is well. */
	FString GetHazardProblem() const;
	ES8KHazardSay GetHazardSay() const;
	/** The line about sections of the route that were never checked; empty when there are none. */
	FString GetUncheckedNote() const;
	void TellPageAboutHazards();
	bool LandscapeHeight(double X, double Y, double& OutZ) const;
	bool FindGround(double X, double Y, double& OutZ) const;
	void DrapeAll();
	void UpdateViewRect();
	void UpdateInputMode();
	void UpdateSight();
	void UpdatePick(double Now);
	/** Reports the ground under a window pixel to the panels. False when there is none. */
	bool PickAt(const FVector2D& Pixel);
	void UpdateSelfTest(double Now);
	void ReadGlassRects(const TSharedPtr<FJsonObject>& Payload);
	void ReadViewportRect(const TSharedPtr<FJsonObject>& Payload);
	void DrawBlur(const FVector2D& Size);
	void OpenGlassTest();
	void UpdateGlassTest(double Now);
	void SaveWindow(const TCHAR* Name) const;
	void UpdateCamera(double Now);
	FString StateText(const TCHAR* Key) const;
	/** The page has set this shared value to null, which is not the same as not having spoken yet. */
	bool IsNoneChosen(const TCHAR* Key) const;
	void TellPageAboutLevel();
};
