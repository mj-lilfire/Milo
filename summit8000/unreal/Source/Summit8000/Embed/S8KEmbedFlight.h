#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

/** Where the camera is and what it looks at: local kilometres east and north, metres above sea level. */
struct FS8KPose
{
	double T = 0.0;
	double V[6] = { 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 };   // eye x, y, altitude; target x, y, altitude
};

/**
 * A flyover sent by the page (message "flight"), and where it has got to. No engine state, so
 * Tests/embed can check it. The times already carry the easing; none is added.
 */
class FS8KFlight
{
public:
	FString Id;
	FString PeakId;
	/** playing, paused, ended or stopped; empty when there has been no flight. */
	FString State;
	/** Why it stopped. */
	FString Reason;
	double T = 0.0;
	double Speed = 1.0;
	/** The lens, up and down the view, in degrees. 38 is what the page's own flyovers use. */
	double FovDeg = 38.0;
	bool bClosed = false;

	bool IsPlaying() const { return State == TEXT("playing"); }
	/** It holds the camera: playing, or paused where it is. */
	bool HasCamera() const { return IsPlaying() || State == TEXT("paused"); }
	/** Seconds for the whole path at speed 1, the way back to the first pose included when it is closed. */
	double Length() const { return Poses.Num() == 0 ? 0.0 : Poses.Last().T + JoinSeconds(); }

	/** A message from the page. Sets State to stopped, with a reason, when it cannot be flown. */
	void Receive(const TSharedPtr<FJsonObject>& Payload)
	{
		const FString NewId = Text(Payload, TEXT("id"));
		const FString Action = Text(Payload, TEXT("action"));
		if (NewId.IsEmpty() || NewId.Compare(Id, ESearchCase::CaseSensitive) != 0)
		{
			*this = FS8KFlight();
			Id = NewId;
			PeakId = Text(Payload, TEXT("peakId"));
			bClosed = Payload->HasTypedField<EJson::Boolean>(TEXT("closed")) && Payload->GetBoolField(TEXT("closed"));
			const FString Problem = NewId.IsEmpty() ? FString(TEXT("the flight has no id")) : ReadPoses(Payload);
			if (!Problem.IsEmpty())
			{
				Poses.Reset();
				Stop(Problem);
				return;
			}
		}
		else if (Poses.Num() == 0)
		{
			bNews = true;   // refused before; the page is told again
			return;
		}
		double Number = 0.0;
		if (Read(Payload, TEXT("speed"), Number) && Number > 0.0)
		{
			Speed = FMath::Clamp(Number, 0.1, 10.0);
		}
		if (Read(Payload, TEXT("fov"), Number) && Number >= 10.0 && Number <= 90.0)
		{
			FovDeg = Number;
		}
		const bool bSeek = Read(Payload, TEXT("fromT"), Number);
		if (bSeek)
		{
			T = FMath::Clamp(Number, 0.0, Length());
		}
		if (Action == TEXT("stop"))
		{
			Stop(TEXT("page"));
		}
		else if (Action == TEXT("pause"))
		{
			Set(TEXT("paused"));
		}
		else if (Action == TEXT("play"))
		{
			if (!bSeek && State == TEXT("ended"))
			{
				T = 0.0;
			}
			Set(TEXT("playing"));
		}
		bNews = true;
	}

	void Stop(const FString& Why)
	{
		Set(TEXT("stopped"));
		Reason = Why;
	}

	/** One frame. */
	void Advance(double Seconds)
	{
		if (!IsPlaying())
		{
			return;
		}
		SinceNews += Seconds;
		T += Seconds * Speed;
		const double Whole = Length();
		if (T >= Whole)
		{
			if (bClosed && Whole > 0.0)
			{
				T = FMath::Fmod(T, Whole);   // round and round until it is stopped
			}
			else
			{
				T = Whole;
				Set(TEXT("ended"));
			}
		}
	}

	/** True when the page is to be told: at each change, and four times a second while it plays. */
	bool TakeNews()
	{
		const bool bTell = bNews || (IsPlaying() && SinceNews >= 0.25);
		if (bTell)
		{
			bNews = false;
			SinceNews = 0.0;
		}
		return bTell;
	}

	/** The pose at a time, on a smooth curve through the poses. */
	FS8KPose At(double Time) const
	{
		FS8KPose Out;
		const int32 Count = Poses.Num();
		if (Count == 0)
		{
			return Out;
		}
		const int32 Legs = JoinSeconds() > 0.0 ? Count : Count - 1;
		int32 Leg = 0;
		while (Leg < Legs - 1 && Time >= TimeOf(Leg + 1))
		{
			++Leg;
		}
		const double From = TimeOf(Leg);
		const double Span = TimeOf(Leg + 1) - From;
		const double U = Span > 0.0 ? FMath::Clamp((Time - From) / Span, 0.0, 1.0) : 0.0;
		const double U2 = U * U;
		const double U3 = U2 * U;
		Out.T = Time;
		for (int32 k = 0; k < 6; ++k)
		{
			const double A = PoseOf(Leg).V[k];
			const double B = PoseOf(Leg + 1).V[k];
			Out.V[k] = (2.0 * U3 - 3.0 * U2 + 1.0) * A + (U3 - 2.0 * U2 + U) * Span * Slope(Leg, k)
				+ (3.0 * U2 - 2.0 * U3) * B + (U3 - U2) * Span * Slope(Leg + 1, k);
		}
		return Out;
	}

	/**
	 * How far to lift the path so that it clears this viewer's own ground. NeedM holds the lift each
	 * sample needs by itself, StepS apart. The lift begins and ends over EaseS seconds, so that the
	 * camera rises for a ridge before it comes to it instead of jumping over it.
	 */
	static TArray<double> SmoothLift(const TArray<double>& NeedM, double StepS, double EaseS, bool bLoop)
	{
		TArray<double> Out;
		const int32 Count = NeedM.Num();
		const int32 Reach = FMath::Max(1, FMath::RoundToInt32(EaseS / StepS));
		for (int32 i = 0; i < Count; ++i)
		{
			double Most = 0.0;
			for (int32 d = -Reach; d <= Reach; ++d)
			{
				int32 j = i + d;
				if (bLoop)
				{
					j = ((j % Count) + Count) % Count;
				}
				if (j >= 0 && j < Count)
				{
					// Full at the sample itself, nothing Reach away, level at both ends.
					const double W = 0.5 + 0.5 * FMath::Cos(UE_DOUBLE_PI * d / Reach);
					Most = FMath::Max(Most, NeedM[j] * W);
				}
			}
			Out.Add(Most);
		}
		return Out;
	}

private:
	TArray<FS8KPose> Poses;
	bool bNews = false;
	double SinceNews = 0.0;

	void Set(const TCHAR* NewState)
	{
		bNews = bNews || State != NewState;
		State = NewState;
		Reason = FString();
	}

	static FString Text(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field)
	{
		return Object->HasTypedField<EJson::String>(Field) ? Object->GetStringField(Field).Left(64) : FString();
	}

	static bool Read(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field, double& Out)
	{
		if (!Object->HasTypedField<EJson::Number>(Field))
		{
			return false;
		}
		Out = Object->GetNumberField(Field);
		return true;
	}

	static bool ReadPair(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field, double& X, double& Y)
	{
		if (!Object->HasTypedField<EJson::Array>(Field))
		{
			return false;
		}
		const TArray<TSharedPtr<FJsonValue>>& Pair = Object->GetArrayField(Field);
		if (Pair.Num() != 2 || Pair[0]->Type != EJson::Number || Pair[1]->Type != EJson::Number)
		{
			return false;
		}
		X = Pair[0]->AsNumber();
		Y = Pair[1]->AsNumber();
		return true;
	}

	/** Empty when all is well. */
	FString ReadPoses(const TSharedPtr<FJsonObject>& Payload)
	{
		if (!Payload->HasTypedField<EJson::Array>(TEXT("poses")))
		{
			return TEXT("this flight is not known and came without poses");
		}
		const TArray<TSharedPtr<FJsonValue>>& List = Payload->GetArrayField(TEXT("poses"));
		if (List.Num() < 2 || List.Num() > 400)
		{
			return TEXT("a flight needs 2 to 400 poses");
		}
		for (const TSharedPtr<FJsonValue>& Entry : List)
		{
			FS8KPose Pose;
			const TSharedPtr<FJsonObject> Object = Entry.IsValid() && Entry->Type == EJson::Object ? Entry->AsObject() : TSharedPtr<FJsonObject>();
			if (!Object.IsValid() || !Read(Object, TEXT("t"), Pose.T)
				|| !ReadPair(Object, TEXT("positionKm"), Pose.V[0], Pose.V[1]) || !Read(Object, TEXT("altM"), Pose.V[2])
				|| !ReadPair(Object, TEXT("targetKm"), Pose.V[3], Pose.V[4]) || !Read(Object, TEXT("targetAltM"), Pose.V[5]))
			{
				return TEXT("a pose could not be read");
			}
			if (Poses.Num() == 0 ? Pose.T != 0.0 : Pose.T <= Poses.Last().T)
			{
				return TEXT("the times do not rise from 0");
			}
			Poses.Add(Pose);
		}
		return Poses.Last().T <= 3600.0 ? FString() : FString(TEXT("the flight is longer than an hour"));
	}

	/** A closed flight whose last pose is its first needs no way back; any other takes an average step. */
	double JoinSeconds() const
	{
		if (!bClosed || Poses.Num() < 2)
		{
			return 0.0;
		}
		return SameEnds() ? 0.0 : Poses.Last().T / (Poses.Num() - 1);
	}

	bool SameEnds() const
	{
		for (int32 k = 0; k < 6; ++k)
		{
			if (FMath::Abs(Poses[0].V[k] - Poses.Last().V[k]) > 0.001)
			{
				return false;
			}
		}
		return true;
	}

	const FS8KPose& PoseOf(int32 i) const { return Poses[i % Poses.Num()]; }
	double TimeOf(int32 i) const { return i < Poses.Num() ? Poses[i].T : Length(); }

	/** Change per second at a pose: from the one before to the one after. */
	double Slope(int32 i, int32 k) const
	{
		const int32 Count = Poses.Num();
		if (bClosed)
		{
			// With the same pose at both ends, the neighbours of that pose are one further in.
			const bool bSame = SameEnds();
			const int32 Ring = bSame ? Count - 1 : Count;
			const int32 Here = i % Ring;
			const int32 Before = (Here + Ring - 1) % Ring;
			const int32 After = (Here + 1) % Ring;
			const double Whole = Length();
			const double Span = FMath::Fmod(Poses[After].T - Poses[Before].T + Whole, Whole);
			return Span > 0.0 ? (Poses[After].V[k] - Poses[Before].V[k]) / Span : 0.0;
		}
		const int32 Before = FMath::Max(0, i - 1);
		const int32 After = FMath::Min(Count - 1, i + 1);
		const double Span = Poses[After].T - Poses[Before].T;
		return Span > 0.0 ? (Poses[After].V[k] - Poses[Before].V[k]) / Span : 0.0;
	}
};
