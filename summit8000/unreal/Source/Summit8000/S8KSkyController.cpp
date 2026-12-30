#include "S8KSkyController.h"

#include "Components/DirectionalLightComponent.h"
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

void AS8KSkyController::BeginPlay()
{
	Super::BeginPlay();
	SettleSeconds = 0.0f;
	if (GetWorld() && GetWorld()->WorldType == EWorldType::Game)
	{
		UseAppSky();
	}
	Apply();
}

void AS8KSkyController::UseAppSky()
{
	// Film jobs save their own cloud and haze into these same levels, and share one cloud material. The app must not
	// open inside a film's cloud, so it starts every mountain from its own plain material and a fixed look.
	UMaterialInterface* Plain = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Materials/S8K_M_CloudApp.S8K_M_CloudApp"));
	if (Plain)
	{
		for (TActorIterator<AVolumetricCloud> It(GetWorld()); It; ++It)
		{
			if (UVolumetricCloudComponent* Cloud = It->FindComponentByClass<UVolumetricCloudComponent>())
			{
				CloudMaterial = nullptr;
				BaseCloudMaterial = Plain;
				Cloud->SetMaterial(Plain);
			}
			break;
		}
	}
	Haze = 0.3f;
	SetCloudLook(TEXT("Sea"), 0.35f);
	if (LatitudeDeg > 34.0f)
	{
		// The dry Karakoram: thin broken cloud low in the valleys. A full sheet lit by a low sun read as a desert.
		CloudAmount = 0.32f;
		CloudBaseKm = FMath::Min(SeaBaseKm, (float)SummitKm.Z - 4.6f);
		CloudDepthKm = 1.2f;
	}
	else if (SummitKm.Z > 8.7)
	{
		// Everest: a broken cloud sea filling the valleys, its tops mostly below 5.9 km so that the upper route stays clear.
		CloudAmount = 0.9f;
		CloudBaseKm = 4.3f;
		CloudDepthKm = 1.6f;
	}
	// Tools/check_app_sky.py reads this line.
	UE_LOG(LogTemp, Display, TEXT("App sky: material %s, amount %.3f, base %.2f km, depth %.2f km, haze %.2f"),
		Plain ? *Plain->GetName() : TEXT("MISSING"), CloudAmount, CloudBaseKm, CloudDepthKm, Haze);
}

void AS8KSkyController::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (SettleSeconds >= 0.0f)
	{
		SettleSeconds += FMath::Min(DeltaSeconds, 0.1f);           // a long loading frame must not use it all up
		if (SettleSeconds > 2.0f)
		{
			SettleSeconds = -1.0f;
		}
		Apply();
	}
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

bool AS8KSkyController::SetCloudLook(FName Look, float Level)
{
	struct FLook { const TCHAR* Name; float Low, Mid, High; float BelowSummitKm; float DepthKm; float Collar; float RadiusKm; };
	// BelowSummitKm is where the base sits under the summit; 0 means use this peak's cloud sea base instead.
	static const FLook Looks[] = {
		{ TEXT("Clear"),    0.00f, 0.00f, 0.08f, 0.0f, 1.6f, 0.0f, 7.0f },
		{ TEXT("Wisps"),    0.54f, 0.66f, 0.74f, 2.35f, 1.0f, 1.0f, 6.0f },
		{ TEXT("Collar"),   0.76f, 0.88f, 1.00f, 2.4f, 2.1f, 1.0f, 8.0f },
		{ TEXT("Sea"),      0.55f, 0.75f, 0.95f, 0.0f, 1.6f, 0.0f, 7.0f },
		{ TEXT("ClosedIn"), 0.80f, 0.95f, 1.00f, 2.8f, 3.2f, 0.0f, 7.0f },
	};
	for (const FLook& L : Looks)
	{
		if (Look != FName(L.Name))
		{
			continue;
		}
		const float K = FMath::Clamp(Level, 0.0f, 1.0f);
		CloudAmount = K < 0.5f ? FMath::Lerp(L.Low, L.Mid, K * 2.0f) : FMath::Lerp(L.Mid, L.High, K * 2.0f - 1.0f);
		CloudBaseKm = L.BelowSummitKm > 0.0f ? (float)SummitKm.Z - L.BelowSummitKm : SeaBaseKm;
		CloudDepthKm = L.DepthKm;
		CloudCollar = L.Collar;
		CollarRadiusKm = L.RadiusKm;
		Apply();
		return true;
	}
	return false;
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
		// A light saved as Stationary silently refuses to turn while the level plays, so the picture kept the saved sun
		// while exposure followed the clock. Make it movable first.
		if (USceneComponent* Root = It->GetRootComponent())
		{
			if (Root->Mobility != EComponentMobility::Movable)
			{
				Root->SetMobility(EComponentMobility::Movable);
			}
		}
		It->SetActorRotation(FRotator(-SunElevationDeg, SunAzimuthDeg + 90.0f, 0.0f));
		SunLightPitchDeg = -(float)It->GetActorRotation().Pitch;       // what the light really does, for tests to check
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
	// At night the sky gives almost no light and the ground went black. In the running app only, add a faint cool light
	// from above. It starts when the sun is 4 degrees down, so no dawn or dusk picture changes.
	const float Night = FMath::SmoothStep(4.0f, 9.0f, -E);
	bNightLightOn = World->IsGameWorld() && Night > 0.0f;
	if (World->IsGameWorld() && (Night > 0.0f || NightLight))
	{
		if (!NightLight)
		{
			NightLight = NewObject<UDirectionalLightComponent>(this, TEXT("NightLight"), RF_Transient);
			NightLight->SetMobility(EComponentMobility::Movable);
			NightLight->SetupAttachment(RootComponent);
			NightLight->bAtmosphereSunLight = false;
			NightLight->SetCastShadows(false);
			NightLight->ForwardShadingPriority = -1;
			NightLight->RegisterComponent();
			NightLight->SetWorldRotation(FRotator(-48.0f, 130.0f, 0.0f));
			NightLight->SetLightColor(FLinearColor(0.62f, 0.74f, 1.0f));
		}
		NightLight->SetIntensity(60.0f * Night);
		NightLight->SetVisibility(Night > 0.0f);
	}

	// A level opens with its saved daylight still in the sky light. With a night exposure that is a white flash,
	// so for the first moments the exposure stays near daylight and then eases down.
	float ShownEV100 = ExposureEV100;
	if (SettleSeconds >= 0.0f && ExposureEV100 < 9.0f)
	{
		ShownEV100 = FMath::Lerp(14.2f, ExposureEV100, FMath::SmoothStep(0.8f, 2.0f, SettleSeconds));
	}
	for (TActorIterator<APostProcessVolume> It(World); It; ++It)
	{
		It->Settings.bOverride_AutoExposureBias = true;
		It->Settings.AutoExposureBias = -ShownEV100;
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
				if (BaseCloudMaterial != Current)
				{
					CloudMaterial = nullptr;                       // the layer was given another material: copy that one
				}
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
				CloudMaterial->SetScalarParameterValue(TEXT("Collar"), CloudCollar);
				CloudMaterial->SetScalarParameterValue(TEXT("CollarRadiusM"), CollarRadiusKm * 1000.0f);
				CloudMaterial->SetScalarParameterValue(TEXT("SummitXM"), (float)SummitKm.X * 1000.0f);
				CloudMaterial->SetScalarParameterValue(TEXT("SummitYM"), (float)-SummitKm.Y * 1000.0f);   // +Y is south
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
