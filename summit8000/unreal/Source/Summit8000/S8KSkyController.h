#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "S8KSkyController.generated.h"

class ADirectionalLight;
class APostProcessVolume;
class UMaterialInstanceDynamic;
class UMaterialInterface;

/**
 * Drives the sun, exposure, cloud and haze from a date, a time of day and a few weather values.
 * Place one in the level; it finds the sun, cloud, atmosphere and post-process actors itself.
 * Change a property (in the editor, from Blueprint, Python or Sequencer) and call Apply, or set
 * HoursPerSecond above zero to let the day run while the level plays.
 */
UCLASS()
class SUMMIT8000_API AS8KSkyController : public AActor
{
	GENERATED_BODY()

public:
	AS8KSkyController();

	/** Latitude of the peak in degrees north. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Place")
	float LatitudeDeg = 27.988f;

	/** Day of the year, 1 to 365. 121 is 1 May. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Time", meta = (ClampMin = "1", ClampMax = "365"))
	int32 DayOfYear = 121;

	/** Local solar time in hours, 0 to 24. 12 is when the sun is due south. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Time", meta = (ClampMin = "0", ClampMax = "24"))
	float SolarTimeHours = 15.0f;

	/** Hours of solar time that pass per real second while playing. 0 holds the time still. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Summit 8000|Time")
	float HoursPerSecond = 0.0f;

	/** 0 is a clear sky, 1 is a full cloud sea. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Weather", meta = (ClampMin = "0", ClampMax = "1"))
	float CloudAmount = 0.75f;

	/** Altitude of the cloud base in kilometres above sea level. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Weather")
	float CloudBaseKm = 3.6f;

	/** Thickness of the cloud layer in kilometres. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Weather")
	float CloudDepthKm = 1.6f;

	/** 0 spreads the cloud across the whole sky; 1 gathers it in a bank round the summit with open sky elsewhere. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Weather", meta = (ClampMin = "0", ClampMax = "1"))
	float CloudCollar = 0.0f;

	/** How far the bank reaches from the summit, in kilometres. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Weather")
	float CollarRadiusKm = 7.0f;

	/** Built summit: kilometres east and north of the level's origin, and its altitude. Set by Scripts/apply_sky.py. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Summit 8000|Place")
	FVector SummitKm = FVector(0.0, 0.0, 8.6);

	/** Cloud base for the cloud sea on this peak, in kilometres. Set by Scripts/apply_sky.py. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Summit 8000|Place")
	float SeaBaseKm = 3.6f;

	/** 0 is very clear air, 1 is heavy haze. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Summit 8000|Weather", meta = (ClampMin = "0", ClampMax = "1"))
	float Haze = 0.3f;

	/** Sun elevation above the horizon in degrees, as last computed. */
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Summit 8000|Result")
	float SunElevationDeg = 0.0f;

	/** Height of the actual sunlight in the level, read back after setting it. Should equal SunElevationDeg. */
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Summit 8000|Result")
	float SunLightPitchDeg = 0.0f;

	/** Sun compass bearing in degrees clockwise from north, as last computed. */
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Summit 8000|Result")
	float SunAzimuthDeg = 0.0f;

	/** Exposure value (EV100) chosen for the current sun height. */
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Summit 8000|Result")
	float ExposureEV100 = 14.0f;

	/** True while the faint night light is on in the running app. The screen should then say it is illustrative. */
	UPROPERTY(Transient, VisibleAnywhere, BlueprintReadOnly, Category = "Summit 8000|Result")
	bool bNightLightOn = false;

	/** Recompute the sun and push every value to the sky actors. */
	UFUNCTION(BlueprintCallable, CallInEditor, Category = "Summit 8000")
	void Apply();

	UFUNCTION(BlueprintCallable, Category = "Summit 8000")
	void SetTime(int32 InDayOfYear, float InSolarTimeHours);

	UFUNCTION(BlueprintCallable, Category = "Summit 8000")
	void SetWeather(float InCloudAmount, float InHaze);

	/**
	 * Named cloud looks: Clear, Wisps, Collar, Sea, ClosedIn. Heights follow this peak's summit.
	 * Level runs 0 (least of that look) to 1 (most); 0.5 is the look as designed. False if the name is unknown.
	 */
	UFUNCTION(BlueprintCallable, Category = "Summit 8000")
	bool SetCloudLook(FName Look, float Level = 0.5f);

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void OnConstruction(const FTransform& Transform) override;

private:
	/** The running app's own opening cloud and haze, whatever a film job last saved in the level. */
	void UseAppSky();

	/** Faint light from above, only when the sun is well down, so the ground can be seen at night. Not moonlight. */
	UPROPERTY(Transient)
	TObjectPtr<class UDirectionalLightComponent> NightLight;

	/** Seconds since the level began, while its sky settles; below zero when that is over. */
	float SettleSeconds = -1.0f;

	/** The cloud layer's own material, kept so the live copy can be rebuilt after a save and reload. */
	UPROPERTY()
	TObjectPtr<UMaterialInterface> BaseCloudMaterial;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> CloudMaterial;
};
