#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

/**
 * Reading hazardCells messages, and deciding what has to be said about them. No engine state, so
 * Tests/embed can check it. The sentences themselves are in S8KEmbedSubsystem.cpp, where a test of
 * the web tool compares them with its own.
 */

/** The web tool's hazard classes and their colours: app/views/hazards-logic.js OVERLAY_CLASSES. Keep in step. */
namespace S8KEmbedHazards
{
	struct FClass
	{
		const TCHAR* Id;
		uint8 R, G, B;
	};
	static const FClass Classes[] = {
		{ TEXT("avalanche"), 255, 122, 92 },
		{ TEXT("runout"), 255, 209, 102 },
		{ TEXT("fall"), 255, 156, 240 },
		{ TEXT("lee"), 185, 168, 255 } };
	static const int32 ClassCount = 4;
	static const int32 MaxCells = 30000;
}

/** One square of the web tool's hazard grid, laid on this level's ground. */
struct FS8KHazardCell
{
	FVector2D Km = FVector2D(0.0, 0.0);
	/** 0 to 1: how serious the class is, not how likely. */
	float Level = 0.0f;
	/** Place in S8KEmbedHazards::Classes, or -1 when the page does not say. */
	int32 Class = -1;
	/** 2 most serious (level 0.8 and up), 1 middle (from 0.5), 0 least. Set in S8KEmbedSubsystem.cpp. */
	int32 Band = 0;
	/** Place in the grid, and which sides (south, east, north, west: 1, 2, 4, 8) border another area. */
	int32 GridX = 0;
	int32 GridY = 0;
	int32 Edges = 0;
	/** Corners south-west, south-east, north-east, north-west, with the steps of the grid smoothed. */
	FVector2D CornerKm[4] = { FVector2D(0.0, 0.0), FVector2D(0.0, 0.0), FVector2D(0.0, 0.0), FVector2D(0.0, 0.0) };
	FVector Corner[4] = { FVector(0.0, 0.0, 0.0), FVector(0.0, 0.0, 0.0), FVector(0.0, 0.0, 0.0), FVector(0.0, 0.0, 0.0) };
	bool bOnGround = false;
	bool bInSight = false;
};

/** One hazardCells message as read, and how much of it has been laid on the ground. */
struct FS8KHazardSet
{
	TArray<FS8KHazardCell> Cells;
	double CellKm = 0.03;
	/** Every cell says which class it is, so colour can mean type of ground. */
	bool bClasses = false;
	FString Basis;
	/** working, ready or failed; empty when the page does not say. */
	FString Status;
	FString Reason;
	/** Sections of the route, by name. */
	struct FSections
	{
		TArray<FString> Names;
		/** False when the page does not say; that is not the same as none. */
		bool bKnown = false;
	};
	/** Never checked; checked only beside an estimated line; checked along a straight line between camps. */
	FSections NotChecked;
	FSections Estimated;
	FSections Straight;
	/** How many sections the route has; 0 when the page does not say. */
	int32 Sections = 0;
	/** Why nothing of the message could be used; empty when it could. */
	FString Refusal;
	/** How many cells the message held, could not be read, have been laid, and have no ground here. */
	int32 Sent = 0;
	int32 Unread = 0;
	int32 Laid = 0;
	int32 OffGround = 0;

	bool IsLaid() const { return Laid >= Cells.Num(); }
};

enum class ES8KHazardSay
{
	Nothing,
	Waiting,
	Drawing,
	Failed,
	/** Some cells are missing. */
	Partly,
	/** Worked out, and no ground qualifies. */
	NoneQualifies
};

namespace S8KEmbedHazards
{
	inline FString TextOf(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field, int32 Most)
	{
		return Object->HasTypedField<EJson::String>(Field) ? Object->GetStringField(Field).Left(Most) : FString();
	}

	inline FS8KHazardSet::FSections SectionsOf(const TSharedPtr<FJsonObject>& Object, const TCHAR* Field)
	{
		FS8KHazardSet::FSections Out;
		if (Object->HasTypedField<EJson::Array>(Field))
		{
			Out.bKnown = true;
			for (const TSharedPtr<FJsonValue>& Entry : Object->GetArrayField(Field))
			{
				// An entry that is not text still counts: it stands for a section all the same.
				const bool bText = Entry.IsValid() && Entry->Type == EJson::String && !Entry->AsString().IsEmpty();
				Out.Names.Add(bText ? Entry->AsString().Left(120) : FString(TEXT("a section with no name")));
			}
		}
		return Out;
	}

	inline FS8KHazardSet Read(const TSharedPtr<FJsonObject>& Payload)
	{
		FS8KHazardSet Set;
		Set.Basis = TextOf(Payload, TEXT("basis"), 300);
		Set.Status = TextOf(Payload, TEXT("status"), 16);
		Set.Reason = TextOf(Payload, TEXT("reason"), 120);
		Set.NotChecked = SectionsOf(Payload, TEXT("notChecked"));
		Set.Estimated = SectionsOf(Payload, TEXT("estimated"));
		Set.Straight = SectionsOf(Payload, TEXT("straight"));
		if (Payload->HasTypedField<EJson::Number>(TEXT("sections")))
		{
			const double Count = Payload->GetNumberField(TEXT("sections"));
			const int32 Named = Set.NotChecked.Names.Num() + Set.Estimated.Names.Num() + Set.Straight.Names.Num();
			// Only a total that can be true is used.
			Set.Sections = Count >= Named && Count <= 1000.0 ? FMath::FloorToInt32(Count) : 0;
		}
		if (!Payload->HasTypedField<EJson::Array>(TEXT("cells")))
		{
			Set.Refusal = TEXT("there is no list of cells");
			return Set;
		}
		const TArray<TSharedPtr<FJsonValue>>& List = Payload->GetArrayField(TEXT("cells"));
		Set.Sent = List.Num();
		const double CellKm = Payload->HasTypedField<EJson::Number>(TEXT("cellSizeKm")) ? Payload->GetNumberField(TEXT("cellSizeKm")) : 0.0;
		if (!(CellKm > 0.0) || CellKm > 1.0)
		{
			Set.Refusal = TEXT("the cell size is missing or out of range");
			return Set;
		}
		Set.CellKm = CellKm;
		if (List.Num() > MaxCells)
		{
			Set.Refusal = TEXT("there are more than 30000 cells");
			return Set;
		}
		Set.bClasses = List.Num() > 0;   // until a cell without one is found
		Set.Cells.Reserve(List.Num());
		for (const TSharedPtr<FJsonValue>& Entry : List)
		{
			const bool bList = Entry.IsValid() && Entry->Type == EJson::Array;
			if (!bList || Entry->AsArray().Num() < 4)
			{
				++Set.Unread;
				continue;
			}
			const TArray<TSharedPtr<FJsonValue>>& N = Entry->AsArray();
			if (N[0]->Type != EJson::Number || N[1]->Type != EJson::Number || N[3]->Type != EJson::Number)
			{
				++Set.Unread;
				continue;
			}
			FS8KHazardCell Cell;
			Cell.Km = FVector2D(N[0]->AsNumber(), N[1]->AsNumber());
			Cell.Level = (float)FMath::Clamp(N[3]->AsNumber(), 0.0, 1.0);
			Cell.GridX = FMath::FloorToInt32(Cell.Km.X / CellKm + 0.25);
			Cell.GridY = FMath::FloorToInt32(Cell.Km.Y / CellKm + 0.25);
			if (N.Num() > 4 && N[4]->Type == EJson::String)
			{
				for (int32 c = 0; c < ClassCount; ++c)
				{
					if (N[4]->AsString() == Classes[c].Id)
					{
						Cell.Class = c;
					}
				}
			}
			Set.bClasses = Set.bClasses && Cell.Class >= 0;
			Set.Cells.Add(Cell);
		}
		if (Set.Sent > 0 && Set.Cells.Num() == 0)
		{
			Set.Refusal = TEXT("none of the cells could be read");
		}
		return Set;
	}

	/**
	 * Ground without colour must never be taken for ground without hazard. So whenever hazard areas
	 * are asked for and there is nothing, or not everything, to see, something is said.
	 *   bWanted: the layer is on.  bHeard: Set came since it was switched on.
	 *   Waited: seconds since then.
	 */
	inline ES8KHazardSay Say(const FS8KHazardSet& Set, bool bWanted, bool bHeard, double Waited)
	{
		// A failure is always worth saying: with the layer off it comes from the page's Hazards tab.
		if (!Set.Refusal.IsEmpty() || (bHeard && Set.Status == TEXT("failed")))
		{
			return ES8KHazardSay::Failed;
		}
		if (Set.Cells.Num() > 0)
		{
			if (!Set.IsLaid())
			{
				return ES8KHazardSay::Drawing;
			}
			const int32 Missing = Set.Unread + Set.OffGround;
			return Missing == 0 ? ES8KHazardSay::Nothing : (Missing >= Set.Sent ? ES8KHazardSay::Failed : ES8KHazardSay::Partly);
		}
		if (!bWanted)
		{
			return ES8KHazardSay::Nothing;   // switched off: an empty set is the right answer
		}
		if (bHeard && Set.Status == TEXT("ready"))
		{
			return ES8KHazardSay::NoneQualifies;
		}
		// A page that gives a status will say when it fails. One that does not gets 20 seconds.
		return (bHeard && Set.Status == TEXT("working")) || Waited < 20.0 ? ES8KHazardSay::Waiting : ES8KHazardSay::Failed;
	}

	/**
	 * Ground without colour may also be ground that was never looked at, or looked at in the wrong
	 * place. This line says so, beside whatever is shown and beside "no ground qualifies"; the
	 * messages for waiting and failing cover the rest. It is empty only when the page has given all
	 * three lists and all are empty. What the page does not say is never taken for "none".
	 */
	inline FString UncheckedNote(const FS8KHazardSet& Set, ES8KHazardSay Said)
	{
		const bool bAnswer = Set.Cells.Num() > 0 || Said == ES8KHazardSay::NoneQualifies;
		if (!bAnswer || Said == ES8KHazardSay::Failed)
		{
			return FString();
		}
		FString Note;
		auto Add = [&Note](const FString& Sentence)
		{
			Note = Note.IsEmpty() ? Sentence : Note + TEXT(" ") + Sentence;
		};
		// The total goes with the first count only.
		bool bCounted = false;
		auto AddCount = [&](const TCHAR* What, int32 Count)
		{
			if (Count == 0)
			{
				return;
			}
			FString Sentence = FString(What) + FString::Printf(TEXT(": %d"), Count);
			if (!bCounted)
			{
				Sentence = Sentence + (Set.Sections > 0 ? FString::Printf(TEXT(" of %d sections"), Set.Sections)
					: FString(Count == 1 ? TEXT(" section") : TEXT(" sections")));
			}
			bCounted = true;
			Add(Sentence + TEXT("."));
		};
		if (!Set.NotChecked.bKnown)
		{
			Add(TEXT("Some sections may not have been checked."));
		}
		AddCount(TEXT("Not checked"), Set.NotChecked.Names.Num());
		AddCount(TEXT("Estimated line"), Set.Estimated.Names.Num());
		AddCount(TEXT("Straight line between camps"), Set.Straight.Names.Num());
		if (bCounted)
		{
			Add(TEXT("This does not mean there is no hazard."));
		}
		// A page that gives no list at all has had its sentence above.
		if (!Set.Estimated.bKnown && Set.NotChecked.bKnown)
		{
			Add(TEXT("Some sections may follow an estimated line."));
		}
		else if (!Set.Straight.bKnown && Set.Estimated.bKnown)
		{
			Add(TEXT("Some sections may follow a straight line between camps."));
		}
		return Note;
	}

	/** The names behind the counts, for the details; empty when there are none. */
	inline FString NamesOf(const TCHAR* What, const FS8KHazardSet::FSections& Sections)
	{
		FString Out;
		for (int32 i = 0; i < Sections.Names.Num(); ++i)
		{
			Out = (i == 0 ? FString(What) + TEXT(": ") : Out + TEXT("; ")) + Sections.Names[i];
		}
		return Out.IsEmpty() ? Out : Out + TEXT(".");
	}

	/**
	 * Areas are drawn whose class is not known, so their colour is a scale and not a kind of ground.
	 * No areas at all is a different thing: then there is no scale to explain.
	 */
	inline bool IsColourScale(const FS8KHazardSet& Set)
	{
		return Set.Cells.Num() > 0 && !Set.bClasses;
	}

	/** What to tell the page about cells that will not be seen; empty when there is nothing to tell. */
	inline FString ErrorFor(const FS8KHazardSet& Set)
	{
		if (!Set.Refusal.IsEmpty())
		{
			return FString(TEXT("hazardCells refused: ")) + Set.Refusal;
		}
		if (Set.Unread > 0)
		{
			return FString::Printf(TEXT("hazardCells: %d of %d cells could not be read"), Set.Unread, Set.Sent);
		}
		return Set.IsLaid() && Set.OffGround > 0
			? FString::Printf(TEXT("hazardCells: %d of %d cells have no ground in this level"), Set.OffGround, Set.Sent)
			: FString();
	}
}
