#pragma once

#include "CoreMinimal.h"

enum class ES8KLevelStatus
{
	None,
	Opening,
	Ready,
	Failed
};

/**
 * Follows one mountain from being chosen to being on screen, and says when to cover the picture and
 * what to tell the page (message "level"). No engine state, so Tests/embed can check it.
 *
 * "Ready" has to mean drawn, not loaded: a level that has just loaded still draws slowly and
 * unfinished for a while. So it waits for a run of quick frames with nothing left to compile. The
 * cover comes off first and "ready" follows a few frames later, so that a page which lifts its own
 * screen on "ready" lifts it from a finished picture, never from the cover.
 */
struct FS8KLevelWatch
{
	FString PeakId;
	FString PeakName;
	/** Why it failed, in plain words. */
	FString Reason;
	ES8KLevelStatus Status = ES8KLevelStatus::None;
	/** The picture is not of this mountain, or not finished. */
	bool bCovered = false;

	/** A mountain was chosen. bLoad: its level is not the one that is open. */
	void Choose(const FString& Id, const FString& Name, bool bLoad)
	{
		Begin(Id, Name, ES8KLevelStatus::Opening);
		bCovered = bLoad;
		Phase = bLoad ? EPhase::Loading : EPhase::Drawing;
	}

	/** It cannot be shown. The picture is still of another mountain, so it stays covered. */
	void Fail(const FString& Id, const FString& Name, const FString& Why)
	{
		Begin(Id, Name, ES8KLevelStatus::Failed);
		Reason = Why;
		bCovered = true;
		Phase = EPhase::Idle;
	}

	/** Nothing is chosen, as on the page's globe. */
	void Clear()
	{
		*this = FS8KLevelWatch();
	}

	/** The engine has been asked for the level. */
	void Asked()
	{
		Frames = 0;
		bAsked = true;
	}

	/** The new level is open and set up. */
	void LevelUp()
	{
		if (Status == ES8KLevelStatus::Opening)
		{
			Phase = EPhase::Drawing;
			Frames = 0;
			QuickFrames = 0;
			Waited = 0.0;
		}
	}

	/** Once per drawn frame. bBusy: shaders or textures are still being made. */
	void Frame(double Seconds, bool bBusy)
	{
		++Frames;
		if (Phase == EPhase::Loading)
		{
			// Loading stops the picture, so many frames in the old level mean that it is not coming.
			if (bAsked && Frames > 300)
			{
				Fail(FString(PeakId), FString(PeakName), TEXT("its 3D level could not be opened"));
			}
		}
		else if (Phase == EPhase::Drawing)
		{
			const int32 Needed = bCovered ? 20 : 5;
			Waited += Seconds;
			QuickFrames = bBusy || Seconds > 0.1 ? 0 : QuickFrames + 1;
			// After 20 seconds the picture is as good as it is going to get on this computer.
			if (QuickFrames >= Needed || (Waited > 20.0 && Frames >= Needed))
			{
				bCovered = false;
				Phase = EPhase::Uncovered;
				Frames = 0;
			}
		}
		else if (Phase == EPhase::Uncovered && Frames >= 3)
		{
			Status = ES8KLevelStatus::Ready;
			Phase = EPhase::Idle;
			bTell = true;
		}
	}

	/** Tell the page again: it has just connected, or has chosen the same mountain once more. */
	void Repeat()
	{
		bTell = Status != ES8KLevelStatus::None;
	}

	/** True once for every change the page has to hear about. */
	bool TakeNews()
	{
		const bool bNews = bTell;
		bTell = false;
		return bNews;
	}

	const TCHAR* StatusWord() const
	{
		return Status == ES8KLevelStatus::Ready ? TEXT("ready") : (Status == ES8KLevelStatus::Failed ? TEXT("failed") : TEXT("opening"));
	}

	FString CoverTitle() const
	{
		return !bCovered ? FString() : FString(Status == ES8KLevelStatus::Failed ? TEXT("No 3D view of ") : TEXT("Opening ")) + PeakName;
	}

	FString CoverNote() const
	{
		return Status == ES8KLevelStatus::Failed ? FString(TEXT("Because ")) + Reason + TEXT(". Choose another mountain.")
			: FString(TEXT("The picture stops while it loads."));
	}

private:
	enum class EPhase
	{
		Idle,
		Loading,
		Drawing,
		Uncovered
	};
	EPhase Phase = EPhase::Idle;
	int32 Frames = 0;
	int32 QuickFrames = 0;
	double Waited = 0.0;
	bool bAsked = false;
	bool bTell = false;

	void Begin(const FString& Id, const FString& Name, ES8KLevelStatus NewStatus)
	{
		PeakId = Id;
		PeakName = Name;
		Reason = FString();
		Status = NewStatus;
		Frames = 0;
		QuickFrames = 0;
		Waited = 0.0;
		bAsked = false;
		bTell = true;
	}
};
