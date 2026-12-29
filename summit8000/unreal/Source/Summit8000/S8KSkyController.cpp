#include "S8KSkyController.h"

#include "Components/SkyAtmosphereComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/PostProcessVolume.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"

AS8KSkyController::AS8KSkyController()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void AS8KSkyController::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);
	Apply();
}

void AS8KSkyController::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (HoursPerSecond != 0.0f)
	{
		SolarTimeHours = FMath::Fmod(SolarTimeHours + HoursPerSecond * DeltaSeconds + 24.0f, 24.0f);
		Apply();
	}
}

void AS8KSkyController::SetTime(int32 InDayOfYear, float InSolarTimeHours)
{
	DayOfYear = FMath::Clamp(InDayOfYear, 1, 365);
	SolarTimeHours = FMath::Fmod(InSolarTimeHours + 24.0f, 24.0f);
	Apply();
}

void AS8KSkyController::SetWeather(float InCloudAmount, float InHaze)
{
	CloudAmount = FMath::Clamp(InCloudAmount, 0.0f, 1.0f);
	Haze = FMath::Clamp(InHaze, 0.0f, 1.0f);
	Apply();
}

void AS8KSkyController::Apply()
{
	UWorld* World = GetWorld();
	if (!World)
	{
		return;
	}

	// Sun position from latitude, day of year and local solar time.
	const double Lat = FMath::DegreesToRadians((double)LatitudeDeg);
	const double Decl = FMath::DegreesToRadians(23.44) * FMath::Sin(2.0 * UE_DOUBLE_PI * (284.0 + DayOfYear) / 365.0);
	const double HourAngle = FMath::DegreesToRadians(15.0 * ((double)SolarTimeHours - 12.0));
	const double SinEl = FMath::Sin(Lat) * FMath::Sin(Decl) + FMath::Cos(Lat) * FMath::Cos(Decl) * FMath::Cos(HourAngle);
	const double El = FMath::Asin(FMath::Clamp(SinEl, -1.0, 1.0));
	// Bearing clockwise from north.
	const double Az = FMath::Atan2(FMath::Sin(HourAngle), FMath::Cos(HourAngle) * FMath::Sin(Lat) - FMath::Tan(Decl) * FMath::Cos(Lat)) + UE_DOUBLE_PI;
	SunElevationDeg = (float)FMath::RadiansToDegrees(El);
	SunAzimuthDeg = (float)FMath::Fmod(FMath::RadiansToDegrees(Az) + 360.0, 360.0);

	// World axes: +X east, +Y south. Light travelling away from the sun has yaw = bearing + 90.
	for (TActorIterator<ADirectionalLight> It(World); It; ++It)
	{
		It->SetActorRotation(FRotator(-SunElevationDeg, SunAzimuthDeg + 90.0f, 0.0f));
		break;
	}

	// Exposure follows the sun: bright day, dimmer low sun, then twilight.
	const float E = SunElevationDeg;
	if (E >= 25.0f)
	{
		ExposureEV100 = 14.2f;
	}
	else if (E >= 5.0f)
	{
		ExposureEV100 = FMath::Lerp(13.5f, 14.2f, (E - 5.0f) / 20.0f);
	}
	else if (E >= 0.0f)
	{
		ExposureEV100 = FMath::Lerp(12.2f, 13.5f, E / 5.0f);
	}
	else
	{
		ExposureEV100 = FMath::Lerp(6.0f, 12.2f, FMath::Clamp((E + 8.0f) / 8.0f, 0.0f, 1.0f));
	}
	for (TActorIterator<APostProcessVolume> It(World); It; ++It)
	{
		It->Settings.bOverride_AutoExposureBias = true;
		It->Settings.AutoExposureBias = -ExposureEV100;
		break;
	}

	// Cloud: the engine material's coverage runs from about -0.4 (clear) to 0.75 (cloud sea).
	for (TActorIterator<AVolumetricCloud> It(World); It; ++It)
	{
		if (UVolumetricCloudComponent* Cloud = It->FindComponentByClass<UVolumetricCloudComponent>())
		{
			Cloud->SetLayerBottomAltitude(CloudBaseKm);
			Cloud->SetLayerHeight(CloudDepthKm);
			UMaterialInterface* Current = Cloud->GetMaterial();
			if (Current && !Current->IsA<UMaterialInstanceDynamic>())
			{
				BaseCloudMaterial = Current;
			}
			if (!CloudMaterial && BaseCloudMaterial)
			{
				CloudMaterial = UMaterialInstanceDynamic::Create(BaseCloudMaterial, this);
			}
			if (CloudMaterial && Cloud->GetMaterial() != CloudMaterial)
			{
				Cloud->SetMaterial(CloudMaterial);
			}
			if (CloudMaterial)
			{
				CloudMaterial->SetScalarParameterValue(TEXT("Cloud_GlobalCoverage"), FMath::Lerp(-0.4f, 0.75f, CloudAmount));
			}
		}
		break;
	}

	// Haze: the atmosphere's Mie scattering scale, 0.002 (very clear) to 0.02 (heavy).
	for (TActorIterator<ASkyAtmosphere> It(World); It; ++It)
	{
		if (USkyAtmosphereComponent* Atmosphere = It->FindComponentByClass<USkyAtmosphereComponent>())
		{
			Atmosphere->SetMieScatteringScale(FMath::Lerp(0.002f, 0.02f, Haze));
		}
		break;
	}
}
