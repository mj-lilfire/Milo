#pragma once

#include "CoreMinimal.h"
#include "GameFramework/DefaultPawn.h"
#include "GameFramework/GameModeBase.h"
#include "S8KFlyPawn.generated.h"

/**
 * Free-fly review camera. W A S D to move, mouse to look, E and Q (or Space and C) up and down.
 * Mouse wheel changes speed; hold Left Shift for a 5x boost. It stops at the terrain surface.
 */
UCLASS()
class SUMMIT8000_API AS8KFlyPawn : public ADefaultPawn
{
	GENERATED_BODY()

public:
	AS8KFlyPawn();

	/** Cruise speed in metres per second. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Summit 8000")
	float SpeedMps = 400.0f;

	virtual void BeginPlay() override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

private:
	bool bBoost = false;
	void ApplySpeed();
	void Faster();
	void Slower();
	void BoostOn();
	void BoostOff();
};

/** Game mode that puts the player in the free-fly pawn. */
UCLASS()
class SUMMIT8000_API AS8KGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AS8KGameMode();
};
