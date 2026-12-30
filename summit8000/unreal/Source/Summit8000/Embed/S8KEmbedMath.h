#pragma once

#include "CoreMinimal.h"

/** Small conversions between the web tool's values and the Unreal levels. No engine state. */
namespace S8KEmbedMath
{
	/** One entry of summit8000/data/peaks.json. */
	struct FPeak
	{
		FString Id;
		FString Name;
		double LatDeg = 0.0;
		double LonDeg = 0.0;
	};

	/**
	 * The address of a panel's page. Edge is left, right, top, bottom or overlay. bStartLive asks the
	 * page to open on the mountain rather than on its opening screen, the globe.
	 */
	inline FString PageUrl(const FString& BaseUrl, const FString& Edge, bool bStartLive)
	{
		const FString Page = BaseUrl + (Edge == TEXT("overlay") ? FString(TEXT("index.html?embed=overlay"))
			: FString(TEXT("index.html?embed=panel&panel=")) + Edge);
		return bStartLive ? Page + TEXT("&start=live") : Page;
	}

	/** The lens across the view, from the lens up and down it, for a view of this width over height. */
	inline double AcrossFov(double UpDownDeg, double Aspect)
	{
		return 2.0 * FMath::RadiansToDegrees(FMath::Atan2(FMath::Tan(FMath::DegreesToRadians(UpDownDeg) * 0.5) * Aspect, 1.0));
	}

	/** Local kilometres (x east, y north) and metres above sea level to a level position in cm. */
	inline FVector KmToWorld(double XKm, double YKm, double AltM)
	{
		return FVector(XKm * 100000.0, -YKm * 100000.0, AltM * 100.0);
	}

	/** The web tool's projection (core/routes.js toLocalKm): A's summit in B's local kilometres. */
	inline FVector2D PeakOffsetKm(const FPeak& A, const FPeak& B)
	{
		const double KmPerDegLon = 111.32;
		const double KmPerDegLat = 110.95;
		return FVector2D(
			(A.LonDeg - B.LonDeg) * FMath::Cos(FMath::DegreesToRadians(B.LatDeg)) * KmPerDegLon,
			(A.LatDeg - B.LatDeg) * KmPerDegLat);
	}

	/** The peak whose level shows this one. Lhotse has no level of its own: it is in Everest's. */
	inline FString HostPeakId(const FString& PeakId)
	{
		return PeakId == TEXT("lhotse") ? FString(TEXT("everest")) : PeakId;
	}

	/** Level name as Scripts/s8k_common.py makes it: nanga-parbat -> NangaParbat, gasherbrum-ii -> GasherbrumIi. */
	inline FString LevelName(const FString& PeakId)
	{
		const FString Host = HostPeakId(PeakId);
		FString Out;
		bool bUpper = true;
		for (int32 i = 0; i < Host.Len(); ++i)
		{
			const TCHAR C = Host[i];
			if (C == TEXT('-'))
			{
				bUpper = true;
				continue;
			}
			Out.AppendChar(bUpper && C >= 'a' && C <= 'z' ? (TCHAR)(C - 'a' + 'A') : C);
			bUpper = false;
		}
		return Out;
	}

	/**
	 * The day of the year and local solar time at which AS8KSkyController puts the sun at this
	 * bearing and height. The controller takes a time, the web tool sends angles, so its formula is
	 * solved backwards here. Two days a year fit; the one nearer NearDay is returned.
	 */
	inline void SunToTime(double LatDeg, double AzimuthDeg, double ElevationDeg, int32 NearDay, int32& OutDay, double& OutSolarHours)
	{
		const double Lat = FMath::DegreesToRadians(LatDeg);
		const double Az = FMath::DegreesToRadians(AzimuthDeg);
		const double El = FMath::DegreesToRadians(ElevationDeg);
		const double MaxDecl = FMath::DegreesToRadians(23.44);
		const double SinDecl = FMath::Sin(Lat) * FMath::Sin(El) + FMath::Cos(Lat) * FMath::Cos(El) * FMath::Cos(Az);
		const double Decl = FMath::Clamp(FMath::Asin(FMath::Clamp(SinDecl, -1.0, 1.0)), -MaxDecl, MaxDecl);

		const double SinHour = -FMath::Cos(El) * FMath::Sin(Az);
		const double CosHour = (FMath::Sin(El) - FMath::Sin(Lat) * FMath::Sin(Decl)) / FMath::Cos(Lat);
		const double HourDeg = FMath::RadiansToDegrees(FMath::Atan2(SinHour, CosHour));
		OutSolarHours = FMath::Fmod(12.0 + HourDeg / 15.0 + 24.0, 24.0);

		// Decl = MaxDecl * sin(2 pi (284 + day) / 365)
		const double A = FMath::Asin(FMath::Clamp(Decl / MaxDecl, -1.0, 1.0));
		int32 BestDay = 1;
		double BestGap = 1000.0;
		for (const double Angle : { A, UE_DOUBLE_PI - A })
		{
			const double Raw = Angle * 365.0 / (2.0 * UE_DOUBLE_PI) - 284.0;
			int32 Day = FMath::RoundToInt32(FMath::Fmod(Raw + 1095.0, 365.0));
			if (Day < 1)
			{
				Day = 365;
			}
			const double Apart = FMath::Abs((double)(Day - NearDay));
			const double Gap = FMath::Min(Apart, 365.0 - Apart);
			if (Gap < BestGap)
			{
				BestGap = Gap;
				BestDay = Day;
			}
		}
		OutDay = BestDay;
	}
}
