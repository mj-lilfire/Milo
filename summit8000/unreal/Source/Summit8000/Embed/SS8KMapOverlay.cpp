#include "SS8KMapOverlay.h"

#include "S8KEmbedSubsystem.h"

#include "Brushes/SlateRoundedBoxBrush.h"
#include "Engine/GameViewportClient.h"
#include "Engine/LocalPlayer.h"
#include "Fonts/FontMeasure.h"
#include "Fonts/SlateFontInfo.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "Rendering/DrawElements.h"
#include "Rendering/RenderingCommon.h"
#include "Rendering/SlateRenderer.h"
#include "SceneView.h"
#include "Styling/CoreStyle.h"

// Colours and sizes: design/glass/tokens.css and the creative director's notes of 30 December 2026.
namespace S8KMapStyle
{
	static FLinearColor Hex(uint8 R, uint8 G, uint8 B, float Alpha = 1.0f)
	{
		FLinearColor Colour = FLinearColor::FromSRGBColor(FColor(R, G, B));
		Colour.A = Alpha;
		return Colour;
	}
	static FLinearColor Ink(float Alpha) { return Hex(10, 14, 20, Alpha); }
	static FLinearColor Amber(float Alpha = 1.0f) { return Hex(255, 162, 58, Alpha); }
	static FLinearColor People(float Alpha = 1.0f) { return Hex(127, 214, 255, Alpha); }
	static FLinearColor Words() { return Hex(244, 247, 250); }
	static FLinearColor Grey() { return Hex(174, 186, 199); }
	static const float BehindAlpha = 0.35f;
	static const double MarkSize = 13.0;
	static const double SelectedSize = 18.0;
	static const double PlateHeight = 24.0;
	static const double SmallPlateHeight = 20.0;   // for the overlay's smaller notes
	static const double StemHeight = 30.0;
	static const double FeatureRange = 400000.0;   // 4 km
}

void SS8KMapOverlay::Construct(const FArguments& InArgs, US8KEmbedSubsystem* InOwner)
{
	Owner = InOwner;
	Plate = FSlateRoundedBoxBrush(FLinearColor::White, 10.0f);
	for (int32 i = 0; i < 2; ++i)
	{
		const float Alpha = i == 0 ? 1.0f : S8KMapStyle::BehindAlpha;
		PersonMark[i] = FSlateRoundedBoxBrush(FLinearColor::White, 20.0f, S8KMapStyle::People(Alpha), 2.5f);
		CampMark[i] = FSlateRoundedBoxBrush(FLinearColor::White, 1.0f, S8KMapStyle::Amber(Alpha), 2.5f);
	}
	SetVisibility(EVisibility::HitTestInvisible);
	SetClipping(EWidgetClipping::ClipToBounds);
	// It follows the camera, so it has to be painted again every frame.
	ForceVolatile(true);
}

FVector2D SS8KMapOverlay::ComputeDesiredSize(float LayoutScaleMultiplier) const
{
	return FVector2D(1.0, 1.0);
}

int32 SS8KMapOverlay::OnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect,
	FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const
{
	const US8KEmbedSubsystem* Host = Owner.Get();
	if (!Host)
	{
		return LayerId;
	}
	const FVector2D LocalSize(AllottedGeometry.GetLocalSize());
	const FSlateFontInfo LabelFont = FCoreStyle::GetDefaultFontStyle("Regular", 12);
	const TSharedRef<FSlateFontMeasure> Measure = FSlateApplication::Get().GetRenderer()->GetFontMeasureService();
	const int32 HazardLayer = LayerId + 1;
	const int32 EdgeLayer = LayerId + 2;
	const int32 LineLayer = LayerId + 3;
	const int32 MarkLayer = LayerId + 4;
	const int32 PersonLayer = LayerId + 5;
	const int32 PlateLayer = LayerId + 6;
	const int32 TextLayer = LayerId + 7;

	auto DrawBox = [&](int32 Layer, const FVector2D& Corner, const FVector2D& BoxSize, const FSlateBrush* Brush, const FLinearColor& Fill)
	{
		FSlateDrawElement::MakeBox(OutDrawElements, Layer,
			AllottedGeometry.ToPaintGeometry(FVector2f(BoxSize), FSlateLayoutTransform(FVector2f(Corner))),
			Brush, ESlateDrawEffect::None, Fill);
	};
	const FSlateFontInfo NoteFont = FCoreStyle::GetDefaultFontStyle("Regular", Host->IsOverlay() ? 10 : 12);
	auto PlateSize = [&](const FString& Words, const FSlateFontInfo& Font) -> FVector2D
	{
		return FVector2D(FVector2D(Measure->Measure(Words, Font)).X + 16.0, Font.Size < 11.0f ? S8KMapStyle::SmallPlateHeight : S8KMapStyle::PlateHeight);
	};
	auto DrawPlate = [&](const FVector2D& Corner, const FString& Words, float Alpha, const FSlateFontInfo& Font)
	{
		const FVector2D BoxSize = PlateSize(Words, Font);
		DrawBox(PlateLayer, Corner, BoxSize, &Plate, S8KMapStyle::Ink(0.88f * Alpha));
		FLinearColor Colour = S8KMapStyle::Words();
		Colour.A = Alpha;
		FSlateDrawElement::MakeText(OutDrawElements, TextLayer,
			AllottedGeometry.ToPaintGeometry(FVector2f(BoxSize), FSlateLayoutTransform(FVector2f(Corner + FVector2D(8.0, Font.Size < 11.0f ? 2.0 : 3.0)))),
			Words, Font, ESlateDrawEffect::None, Colour);
	};
	auto DrawStroke = [&](int32 Layer, const TArray<FVector2f>& Points, const FLinearColor& Colour, float Width)
	{
		FSlateDrawElement::MakeLines(OutDrawElements, Layer, AllottedGeometry.ToPaintGeometry(), Points, ESlateDrawEffect::None, Colour, true, Width);
	};
	auto DrawDashes = [&](const TArray<FVector2f>& Points, const FLinearColor& Colour, float Width)
	{
		const double On = 9.0;
		const double Off = 7.0;
		double Along = 0.0;
		for (int32 i = 1; i < Points.Num(); ++i)
		{
			const FVector2D From(Points[i - 1]);
			const FVector2D To(Points[i]);
			const double Length = FVector2D::Distance(From, To);
			// A leg this long reaches far outside the view; dashing it all would cost more than it shows.
			if (Length < 0.01 || Length > 4000.0)
			{
				continue;
			}
			double At = 0.0;
			while (At < Length)
			{
				const double Phase = FMath::Fmod(Along + At, On + Off);
				const bool bInk = Phase < On;
				const double Next = FMath::Min(Length, At + FMath::Max(0.5, (bInk ? On : On + Off) - Phase));
				if (bInk)
				{
					TArray<FVector2f> Dash;
					Dash.Add(FVector2f(FMath::Lerp(From, To, At / Length)));
					Dash.Add(FVector2f(FMath::Lerp(From, To, Next / Length)));
					DrawStroke(LineLayer, Dash, Colour, Width);
				}
				At = Next;
			}
			Along += Length;
		}
	};

	// Where the notes will go, worked out first so that labels can keep clear of them.
	const TArray<FString> Captions = Host->GetCaptions();
	const FVector2D Notes(Host->GetNotesCorner().X * LocalSize.X + 10.0, Host->GetNotesCorner().Y * LocalSize.Y - 10.0);
	// Five lines have to fit the 120 px the page keeps clear for them in the overlay.
	const double NoteStep = Host->IsOverlay() ? 23.0 : 27.0;
	const double NotesTop = Notes.Y - NoteStep * Captions.Num();
	double NotesWidth = 0.0;
	for (const FString& Caption : Captions)
	{
		NotesWidth = FMath::Max(NotesWidth, PlateSize(Caption, NoteFont).X);
	}
	const FBox2D NotesArea(FVector2D(Notes.X - 4.0, NotesTop - 4.0), FVector2D(Notes.X + NotesWidth + 4.0, Notes.Y + 4.0));

	// World to window pixels, with the camera of this frame.
	APlayerController* Player = Host->GetPlayer();
	ULocalPlayer* LocalPlayer = Player ? Player->GetLocalPlayer() : nullptr;
	FSceneViewProjectionData Projection;
	const FS8KLevelWatch& Level = Host->GetLevel();
	if (Level.bCovered)
	{
		// The page already names the new mountain while the old one is still in the picture, and the
		// picture stops while the level loads. So the old one is covered, not left under a wrong name.
		DrawBox(HazardLayer, FVector2D(0.0, 0.0), LocalSize, FCoreStyle::Get().GetBrush("GenericWhiteBox"), S8KMapStyle::Ink(0.97f));
		const FSlateFontInfo BigFont = FCoreStyle::GetDefaultFontStyle("Bold", 40);
		const FString BigWords = Level.CoverTitle();
		const FString SmallWords = Level.CoverNote();
		auto DrawMiddle = [&](const FString& Words, const FSlateFontInfo& Font, double Y, const FLinearColor& Colour)
		{
			const FVector2D WordSize(Measure->Measure(Words, Font));
			FSlateDrawElement::MakeText(OutDrawElements, EdgeLayer,
				AllottedGeometry.ToPaintGeometry(FVector2f(WordSize), FSlateLayoutTransform(FVector2f(FVector2D((LocalSize.X - WordSize.X) * 0.5, Y)))),
				Words, Font, ESlateDrawEffect::None, Colour);
		};
		DrawMiddle(BigWords, BigFont, LocalSize.Y * 0.5 - 60.0, S8KMapStyle::Words());
		DrawMiddle(SmallWords, LabelFont, LocalSize.Y * 0.5 + 16.0, S8KMapStyle::Grey());
	}
	else if (LocalPlayer && LocalPlayer->ViewportClient && LocalPlayer->ViewportClient->Viewport
		&& LocalPlayer->GetProjectionData(LocalPlayer->ViewportClient->Viewport, Projection, INDEX_NONE))
	{
		const FMatrix ViewProjection = Projection.ComputeViewProjectionMatrix();
		const FIntRect ViewRect = Projection.GetConstrainedViewRect();
		FVector2D WindowPixels(1.0, 1.0);
		LocalPlayer->ViewportClient->GetViewportSize(WindowPixels);
		const FVector2D Origin = Host->GetViewOrigin();
		const FVector2D Extent = Host->GetViewSize();

		auto ToLocal = [&](const FVector& World, FVector2D& Out) -> bool
		{
			FVector2D Pixel;
			if (!FSceneView::ProjectWorldToScreen(World, ViewRect, ViewProjection, Pixel))
			{
				return false;   // behind the camera
			}
			Out.X = (Pixel.X / WindowPixels.X - Origin.X) / Extent.X * LocalSize.X;
			Out.Y = (Pixel.Y / WindowPixels.Y - Origin.Y) / Extent.Y * LocalSize.Y;
			// Far outside the view the numbers grow without limit; Slate should not see those.
			return FMath::Abs(Out.X) < 20000.0 && FMath::Abs(Out.Y) < 20000.0;
		};

		if (Host->GetHazards().Num() > 0)
		{
			// All cells in one drawing call. What is behind a ridge is left out: a wash of colour
			// showing through a mountain would be read as being on it.
			const FSlateResourceHandle Handle = FSlateApplication::Get().GetRenderer()->GetResourceHandle(*FCoreStyle::Get().GetBrush("GenericWhiteBox"));
			if (const FSlateShaderResourceProxy* Proxy = Handle.GetResourceProxy())
			{
				const FVector2f Texel = Proxy->StartUV + Proxy->SizeUV * 0.5f;
				const FSlateRenderTransform& Transform = AllottedGeometry.GetAccumulatedRenderTransform();
				TArray<FSlateVertex> Vertices;
				TArray<SlateIndex> Indices;
				auto AddQuad = [&](const FVector2D* Corners, const FColor& Colour)
				{
					const SlateIndex First = (SlateIndex)Vertices.Num();
					for (int32 c = 0; c < 4; ++c)
					{
						Vertices.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(Transform, FVector2f(Corners[c]), Texel, Colour, FColor(0, 0, 0, 0)));
					}
					for (const int32 Offset : { 0, 1, 2, 0, 2, 3 })
					{
						Indices.Add(First + (SlateIndex)Offset);
					}
				};
				for (const FS8KHazardCell& Cell : Host->GetHazards())
				{
					FVector2D At[4];
					if (!Cell.bOnGround || !Cell.bInSight || !ToLocal(Cell.Corner[0], At[0])
						|| At[0].X < -100.0 || At[0].Y < -100.0 || At[0].X > LocalSize.X + 100.0 || At[0].Y > LocalSize.Y + 100.0
						|| !ToLocal(Cell.Corner[1], At[1]) || !ToLocal(Cell.Corner[2], At[2]) || !ToLocal(Cell.Corner[3], At[3]))
					{
						continue;
					}
					FLinearColor Shade = FMath::Lerp(S8KMapStyle::Hex(242, 201, 76), S8KMapStyle::Hex(255, 80, 60), Cell.Level);
					if (Host->HasHazardClasses())
					{
						const S8KEmbedHazards::FClass& Class = S8KEmbedHazards::Classes[Cell.Class];
						Shade = S8KMapStyle::Hex(Class.R, Class.G, Class.B);
					}
					const FColor Line = Shade.ToFColor(false);
					Shade.A = 0.25f + 0.05f * Cell.Level;   // light enough for snow and rock to show through
					AddQuad(At, Shade.ToFColor(false));

					// Not by colour alone: each area has an outline, solid for the most serious ground,
					// dashed for the middle, dotted for the least. It reads at any distance.
					if (Cell.Edges == 0)
					{
						continue;
					}
					const double CellPx = FMath::Max3(1.0, FVector2D::Distance(At[0], At[1]), FVector2D::Distance(At[0], At[3]));
					const double MarkPx = Cell.Band == 1 ? 9.0 : 3.0;
					const int32 MarkCells = FMath::Max(1, FMath::RoundToInt32(MarkPx / CellPx));
					if (Cell.Band < 2 && FMath::FloorToInt32((double)(Cell.GridX + Cell.GridY) / MarkCells) % 2 != 0)
					{
						continue;
					}
					const double HalfWidth = Cell.Band == 2 ? 1.1 : 0.9;
					for (int32 Side = 0; Side < 4; ++Side)
					{
						if ((Cell.Edges & (1 << Side)) == 0)
						{
							continue;
						}
						const FVector2D A = At[Side];
						const FVector2D B = At[(Side + 1) % 4];
						const double Length = FVector2D::Distance(A, B);
						if (Length < 0.01)
						{
							continue;
						}
						const FVector2D Across((A.Y - B.Y) / Length * HalfWidth, (B.X - A.X) / Length * HalfWidth);
						const FVector2D Strip[4] = { A + Across, B + Across, B - Across, A - Across };
						AddQuad(Strip, Line);
					}
				}
				if (Indices.Num() > 0)
				{
					FSlateDrawElement::MakeCustomVerts(OutDrawElements, HazardLayer, Handle, Vertices, Indices, nullptr, 0, 0);
				}
			}
		}

		if (Host->IsLayerOn(TEXT("route")) && !Host->IsRouteOff())
		{
			// In runs of equal visibility: solid with a dark edge in sight, dashed and faint behind a ridge.
			bool bRunSchematic = false;
			TArray<FVector2f> Run;
			bool bRunInSight = true;
			auto Flush = [&]()
			{
				if (Run.Num() > 1)
				{
					if (bRunSchematic)
					{
						DrawDashes(Run, S8KMapStyle::Grey(), 1.5f);
					}
					else if (bRunInSight)
					{
						DrawStroke(EdgeLayer, Run, S8KMapStyle::Ink(0.7f), 6.0f);
						DrawStroke(LineLayer, Run, S8KMapStyle::Amber(), 3.0f);
					}
					else
					{
						DrawDashes(Run, S8KMapStyle::Amber(S8KMapStyle::BehindAlpha), 3.0f);
					}
				}
				Run.Reset();
			};
			for (const FS8KMapPoint& Point : Host->GetRouteLine())
			{
				FVector2D At;
				if (!Point.bOnGround || !ToLocal(Point.World, At))
				{
					Flush();
					continue;
				}
				if (Point.bStartsPiece)
				{
					Flush();
				}
				if (Run.Num() > 0 && Point.bInSight != bRunInSight)
				{
					Run.Add(FVector2f(At));
					Flush();
				}
				if (Run.Num() == 0)
				{
					bRunInSight = Point.bInSight;
					bRunSchematic = Point.bSchematic;
				}
				Run.Add(FVector2f(At));
			}
			Flush();
		}

		// Marks first, then the labels in order of importance: summit, selected, nearest.
		struct FLabel
		{
			const FS8KMapPoint* Point;
			FVector2D At;
			int32 Rank;
			double Distance;
		};
		TArray<FLabel> Labels;
		FVector Eye;
		FRotator Look;
		Player->GetPlayerViewPoint(Eye, Look);
		auto DrawPoints = [&](const TArray<FS8KMapPoint>& Points)
		{
			for (const FS8KMapPoint& Point : Points)
			{
				FVector2D At;
				if (!Point.bOnGround || !ToLocal(Point.World, At))
				{
					continue;
				}
				if (Point.bFeature && !Point.bSelected && FVector::Dist(Eye, Point.World) > S8KMapStyle::FeatureRange)
				{
					continue;   // from afar, steps and cols only crowd the summit
				}
				const int32 Behind = Point.bInSight ? 0 : 1;
				const float Alpha = Point.bInSight ? 1.0f : S8KMapStyle::BehindAlpha;
				if (Point.bMarker)
				{
					// People stand on a short stem above their spot, so that someone at a camp does
					// not hide its square or share its label.
					const FVector2D Foot = At;
					At.Y -= S8KMapStyle::StemHeight;
					TArray<FVector2f> Stem;
					Stem.Add(FVector2f(Foot));
					Stem.Add(FVector2f(At));
					DrawStroke(MarkLayer, Stem, S8KMapStyle::Ink(0.8f * Alpha), 4.0f);
					DrawStroke(PersonLayer, Stem, S8KMapStyle::People(Alpha), 2.0f);
				}
				const bool bHollow = Point.bMarker ? Point.bEstimated : Point.bDerived;
				const double MarkPx = Point.bSelected ? S8KMapStyle::SelectedSize : S8KMapStyle::MarkSize;
				const FLinearColor Fill = bHollow ? S8KMapStyle::Ink(0.7f * Alpha)
					: (Point.bMarker ? S8KMapStyle::People(Alpha) : S8KMapStyle::Amber(Alpha));
				DrawBox(Point.bMarker ? PersonLayer : MarkLayer, At - FVector2D(MarkPx * 0.5, MarkPx * 0.5), FVector2D(MarkPx, MarkPx),
					Point.bMarker ? &PersonMark[Behind] : &CampMark[Behind], Fill);
				Labels.Add(FLabel{ &Point, At, Point.bSummit ? 0 : (Point.bSelected ? 1 : 2), FVector::Dist(Eye, Point.World) });
			}
		};
		if (Host->IsLayerOn(TEXT("camps")) && !Host->IsRouteOff())
		{
			DrawPoints(Host->GetWaypoints());
		}
		if (Host->IsLayerOn(TEXT("tracks")))
		{
			DrawPoints(Host->GetMarkers());
		}
		Labels.Sort([](const FLabel& A, const FLabel& B) { return A.Rank != B.Rank ? A.Rank < B.Rank : A.Distance < B.Distance; });
		TArray<FBox2D> Taken;
		Taken.Add(NotesArea);
		// The page lies on top of these labels, so one that runs under a panel loses its end.
		for (const FBox2D& Page : Host->GetPageAreas())
		{
			Taken.Add(FBox2D(FVector2D(Page.Min.X * LocalSize.X, Page.Min.Y * LocalSize.Y), FVector2D(Page.Max.X * LocalSize.X, Page.Max.Y * LocalSize.Y)));
		}
		for (const FLabel& Label : Labels)
		{
			// To the right if there is room, else left, above or below. If nowhere, the mark stands alone.
			const FVector2D Plate2D = PlateSize(Label.Point->Label, LabelFont);
			const FVector2D Places[4] = {
				FVector2D(14.0, -Plate2D.Y * 0.5), FVector2D(-14.0 - Plate2D.X, -Plate2D.Y * 0.5),
				FVector2D(-Plate2D.X * 0.5, -14.0 - Plate2D.Y), FVector2D(-Plate2D.X * 0.5, 14.0) };
			for (const FVector2D& Place : Places)
			{
				const FVector2D Corner = Label.At + Place;
				const FBox2D Area(Corner, Corner + Plate2D);
				const bool bInside = Area.Min.X >= 0.0 && Area.Min.Y >= 0.0 && Area.Max.X <= LocalSize.X && Area.Max.Y <= LocalSize.Y;
				if (bInside && !Taken.ContainsByPredicate([&Area](const FBox2D& Other) { return Other.Intersect(Area); }))
				{
					Taken.Add(Area);
					DrawPlate(Corner, Label.Point->Label, Label.Point->bInSight ? 1.0f : 0.6f, LabelFont);
					break;
				}
			}
		}
	}

	double Y = NotesTop;
	for (int32 i = 0; i < Captions.Num(); ++i)
	{
		const FVector2D Corner(Notes.X, Y);
		DrawPlate(Corner, Captions[i], 1.0f, NoteFont);
		if (i == Captions.Num() - 1 && LocalSize.X > 1.0 && LocalSize.Y > 1.0)
		{
			// The credit line can be clicked: say where it is, in window pixels.
			FVector2D Window(1.0, 1.0);
			if (LocalPlayer && LocalPlayer->ViewportClient)
			{
				LocalPlayer->ViewportClient->GetViewportSize(Window);
			}
			auto ToWindow = [&](const FVector2D& Local) -> FVector2D
			{
				return FVector2D((Host->GetViewOrigin().X + Local.X / LocalSize.X * Host->GetViewSize().X) * Window.X,
					(Host->GetViewOrigin().Y + Local.Y / LocalSize.Y * Host->GetViewSize().Y) * Window.Y);
			};
			// With hazard areas showing, the line above it opens the same details.
			const int32 First = FMath::Max(0, i + 1 - Host->GetClickableNotes());
			double Width = 0.0;
			for (int32 n = First; n <= i; ++n)
			{
				Width = FMath::Max(Width, PlateSize(Captions[n], NoteFont).X);
			}
			Host->SetCreditArea(FBox2D(ToWindow(Corner - FVector2D(0.0, NoteStep * (i - First))), ToWindow(Corner + FVector2D(Width, NoteStep))));
		}
		Y += NoteStep;
	}
	return TextLayer;
}
