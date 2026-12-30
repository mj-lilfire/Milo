#pragma once

#include "CoreMinimal.h"
#include "GameFramework/DefaultPawn.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "S8KFlyPawn.generated.h"

/**
 * Free-fly review camera. W A S D to move, mouse to look, E and Q (or Space and C) up and down.
 * Mouse wheel changes speed; hold Left Shift for a 5x boost. It stops at the terrain surface.
 * R shows or hides the route overlay (lines and markers), T its text labels, H the help card.
 * Layers are actors tagged by the build scripts: S8KRoute, S8KRouteLabel.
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

	/** Show or hide every actor carrying the tag (S8KRoute, S8KRouteLabel). Callable from the web bridge later. */
	UFUNCTION(BlueprintCallable, Category = "Summit 8000")
	void SetLayerVisible(FName LayerTag, bool bVisible);

	UFUNCTION(BlueprintCallable, Category = "Summit 8000")
	bool IsLayerVisible(FName LayerTag) const;

	/** True while the help card should be drawn. */
	bool bShowHelp = true;
	float HelpUntil = 12.0f;

	virtual void BeginPlay() override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

private:
	bool bBoost = false;
	void ApplySpeed();
	void Faster();
	void Slower();
	void BoostOn();
	void BoostOff();
	void ToggleRoute();
	void ToggleLabels();
	void ToggleHelp();
	TMap<FName, bool> LayerState;
};

/** Draws the help card: the controls, and which layers are on. */
UCLASS()
class SUMMIT8000_API AS8KHud : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;
};

/** Game mode that puts the player in the free-fly pawn. */
UCLASS()
class SUMMIT8000_API AS8KGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AS8KGameMode();
};
