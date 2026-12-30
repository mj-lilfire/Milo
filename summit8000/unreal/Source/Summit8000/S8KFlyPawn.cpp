#include "S8KFlyPawn.h"

#include "Components/InputComponent.h"
#include "Components/SphereComponent.h"
#include "GameFramework/FloatingPawnMovement.h"
#include "InputCoreTypes.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"

AS8KFlyPawn::AS8KFlyPawn()
{
	// A 2 m sphere that slides along the terrain instead of passing through it.
	if (USphereComponent* Sphere = GetCollisionComponent())
	{
		Sphere->InitSphereRadius(200.0f);
	}
	if (UStaticMeshComponent* Mesh = GetMeshComponent())
	{
		Mesh->SetVisibility(false);
	}
}

void AS8KFlyPawn::BeginPlay()
{
	Super::BeginPlay();
	ApplySpeed();
	UE_LOG(LogTemp, Display, TEXT("S8KFlyPawn ready at %s, %.0f m/s"), *GetActorLocation().ToString(), SpeedMps);
}

void AS8KFlyPawn::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);   // W A S D, mouse look, E/Q, Space/C
	PlayerInputComponent->BindKey(EKeys::MouseScrollUp, IE_Pressed, this, &AS8KFlyPawn::Faster);
	PlayerInputComponent->BindKey(EKeys::MouseScrollDown, IE_Pressed, this, &AS8KFlyPawn::Slower);
	PlayerInputComponent->BindKey(EKeys::LeftShift, IE_Pressed, this, &AS8KFlyPawn::BoostOn);
	PlayerInputComponent->BindKey(EKeys::LeftShift, IE_Released, this, &AS8KFlyPawn::BoostOff);
	PlayerInputComponent->BindKey(EKeys::R, IE_Pressed, this, &AS8KFlyPawn::ToggleRoute);
	PlayerInputComponent->BindKey(EKeys::T, IE_Pressed, this, &AS8KFlyPawn::ToggleLabels);
	PlayerInputComponent->BindKey(EKeys::H, IE_Pressed, this, &AS8KFlyPawn::ToggleHelp);
}

void AS8KFlyPawn::ApplySpeed()
{
	if (UFloatingPawnMovement* Move = Cast<UFloatingPawnMovement>(GetMovementComponent()))
	{
		const float Cm = SpeedMps * 100.0f * (bBoost ? 5.0f : 1.0f);
		Move->MaxSpeed = Cm;
		Move->Acceleration = Cm * 2.0f;
		Move->Deceleration = Cm * 4.0f;
	}
}

void AS8KFlyPawn::Faster()
{
	SpeedMps = FMath::Clamp(SpeedMps * 1.5f, 5.0f, 5000.0f);
	ApplySpeed();
}

void AS8KFlyPawn::Slower()
{
	SpeedMps = FMath::Clamp(SpeedMps / 1.5f, 5.0f, 5000.0f);
	ApplySpeed();
}

void AS8KFlyPawn::BoostOn()
{
	bBoost = true;
	ApplySpeed();
}

void AS8KFlyPawn::BoostOff()
{
	bBoost = false;
	ApplySpeed();
}

void AS8KFlyPawn::SetLayerVisible(FName LayerTag, bool bVisible)
{
	LayerState.Add(LayerTag, bVisible);
	if (UWorld* World = GetWorld())
	{
		for (TActorIterator<AActor> It(World); It; ++It)
		{
			if (It->ActorHasTag(LayerTag))
			{
				It->SetActorHiddenInGame(!bVisible);
			}
		}
	}
}

bool AS8KFlyPawn::IsLayerVisible(FName LayerTag) const
{
	const bool* State = LayerState.Find(LayerTag);
	return State ? *State : true;
}

void AS8KFlyPawn::ToggleRoute()
{
	const bool bOn = !IsLayerVisible(TEXT("S8KRoute"));
	SetLayerVisible(TEXT("S8KRoute"), bOn);
	SetLayerVisible(TEXT("S8KRouteLabel"), bOn);       // labels never float on their own
}

void AS8KFlyPawn::ToggleLabels()
{
	SetLayerVisible(TEXT("S8KRouteLabel"), !IsLayerVisible(TEXT("S8KRouteLabel")) && IsLayerVisible(TEXT("S8KRoute")));
}

void AS8KFlyPawn::ToggleHelp()
{
	bShowHelp = !bShowHelp;
	HelpUntil = 0.0f;                                     // from now on it stays as toggled
}

void AS8KHud::DrawHUD()
{
	Super::DrawHUD();
	const AS8KFlyPawn* Pawn = Cast<AS8KFlyPawn>(GetOwningPawn());
	if (!Pawn || !GEngine)
	{
		return;
	}
	const bool bTimed = Pawn->HelpUntil > 0.0f;
	if (!Pawn->bShowHelp || (bTimed && GetWorld()->GetTimeSeconds() > Pawn->HelpUntil))
	{
		return;
	}
	bool bHasRoute = false;
	for (TActorIterator<AActor> It(GetWorld()); It; ++It)
	{
		if (It->ActorHasTag(TEXT("S8KRoute"))) { bHasRoute = true; break; }
	}
	TArray<FString> Lines;
	Lines.Add(TEXT("W A S D  move        Mouse  look        E / Q  up / down"));
	Lines.Add(TEXT("Mouse wheel  speed        Left Shift  5x faster        Alt+F4  quit"));
	if (bHasRoute)
	{
		Lines.Add(FString::Printf(TEXT("R  route overlay (%s)        T  camp labels (%s)        H  this card"),
			Pawn->IsLayerVisible(TEXT("S8KRoute")) ? TEXT("on") : TEXT("off"),
			Pawn->IsLayerVisible(TEXT("S8KRouteLabel")) ? TEXT("on") : TEXT("off")));
		Lines.Add(TEXT("Route: OpenStreetMap mapped line where one exists (approximate, not for navigation); dim links are schematic."));
	}
	else
	{
		Lines.Add(TEXT("H  this card        (no route overlay built for this level)"));
	}
	UFont* Font = GEngine->GetMediumFont();
	const float Scale = 1.5f, X = 28.0f, LineH = 26.0f;
	float Y = 24.0f;
	DrawRect(FLinearColor(0.0f, 0.0f, 0.0f, 0.45f), X - 12.0f, Y - 10.0f, 760.0f, LineH * Lines.Num() + 20.0f);
	for (const FString& L : Lines)
	{
		DrawText(L, FLinearColor::White, X, Y, Font, Scale);
		Y += LineH;
	}
}

AS8KGameMode::AS8KGameMode()
{
	DefaultPawnClass = AS8KFlyPawn::StaticClass();
	HUDClass = AS8KHud::StaticClass();
}
