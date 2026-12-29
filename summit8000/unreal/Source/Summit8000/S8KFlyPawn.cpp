#include "S8KFlyPawn.h"

#include "Components/InputComponent.h"
#include "Components/SphereComponent.h"
#include "GameFramework/FloatingPawnMovement.h"
#include "InputCoreTypes.h"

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

AS8KGameMode::AS8KGameMode()
{
	DefaultPawnClass = AS8KFlyPawn::StaticClass();
}
