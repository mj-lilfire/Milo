#include "SS8KMapOverlay.h"

#include "S8KEmbedSubsystem.h"

#include "Engine/GameViewportClient.h"
#include "Engine/LocalPlayer.h"
#include "Fonts/SlateFontInfo.h"
#include "GameFramework/PlayerController.h"
#include "Rendering/DrawElements.h"
#include "SceneView.h"
#include "Styling/CoreStyle.h"

void SS8KMapOverlay::Construct(const FArguments& InArgs, US8KEmbedSubsystem* InOwner)
{
	Owner = InOwner;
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
	const FSlateBrush* White = FCoreStyle::Get().GetBrush("GenericWhiteBox");
	const FSlateFontInfo LabelFont = FCoreStyle::GetDefaultFontStyle("Regular", 10, FFontOutlineSettings(1, FLinearColor::Black));
	const int32 LineLayer = LayerId + 1;
	const int32 DotLayer = LayerId + 2;
	const int32 TextLayer = LayerId + 3;

	auto DrawBox = [&](const FVector2D& Middle, double Size, const FLinearColor& Colour)
	{
		const FVector2D Corner = Middle - FVector2D(Size * 0.5, Size * 0.5);
		FSlateDrawElement::MakeBox(OutDrawElements, DotLayer,
			AllottedGeometry.ToPaintGeometry(FVector2f((float)Size, (float)Size), FSlateLayoutTransform(FVector2f(Corner))),
			White, ESlateDrawEffect::None, Colour);
	};
	auto DrawWords = [&](const FVector2D& At, const FString& Words, const FLinearColor& Colour)
	{
		FSlateDrawElement::MakeText(OutDrawElements, TextLayer,
			AllottedGeometry.ToPaintGeometry(FVector2f(600.0f, 18.0f), FSlateLayoutTransform(FVector2f(At))),
			Words, LabelFont, ESlateDrawEffect::None, Colour);
	};

	// World to window pixels, with the camera of this frame.
	APlayerController* Player = Host->GetPlayer();
	ULocalPlayer* LocalPlayer = Player ? Player->GetLocalPlayer() : nullptr;
	FSceneViewProjectionData Projection;
	if (LocalPlayer && LocalPlayer->ViewportClient && LocalPlayer->ViewportClient->Viewport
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

		if (Host->IsLayerOn(TEXT("route")))
		{
			// The line in runs of equal visibility: solid in sight, faint behind terrain.
			const FLinearColor InSight(1.0f, 0.55f, 0.1f, 1.0f);
			const FLinearColor Hidden(1.0f, 0.55f, 0.1f, 0.25f);
			TArray<FVector2f> Run;
			bool bRunInSight = true;
			auto Flush = [&]()
			{
				if (Run.Num() > 1)
				{
					FSlateDrawElement::MakeLines(OutDrawElements, LineLayer, AllottedGeometry.ToPaintGeometry(),
						Run, ESlateDrawEffect::None, bRunInSight ? InSight : Hidden, true, 2.5f);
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
				if (Run.Num() > 0 && Point.bInSight != bRunInSight)
				{
					Run.Add(FVector2f(At));
					Flush();
				}
				if (Run.Num() == 0)
				{
					bRunInSight = Point.bInSight;
				}
				Run.Add(FVector2f(At));
			}
			Flush();
		}

		TArray<FVector2D> LabelsAt;
		auto DrawPoint = [&](const FS8KMapPoint& Point, const FLinearColor& Colour)
		{
			FVector2D At;
			if (!Point.bOnGround || !ToLocal(Point.World, At))
			{
				return;
			}
			FLinearColor Shade = Colour;
			Shade.A = Point.bInSight ? 1.0f : 0.35f;
			const double DotSize = Point.bSelected ? 13.0 : 9.0;
			DrawBox(At, DotSize + 3.0, FLinearColor(0.0f, 0.0f, 0.0f, Shade.A));
			DrawBox(At, DotSize, Shade);
			if (Point.bEstimated)
			{
				DrawBox(At, DotSize - 4.0, FLinearColor(0.0f, 0.0f, 0.0f, Shade.A));   // hollow: not a fix
			}
			for (const FVector2D& Other : LabelsAt)
			{
				if (FMath::Abs(Other.X - At.X) < 150.0 && FMath::Abs(Other.Y - At.Y) < 15.0 && !Point.bSelected)
				{
					return;   // the label would land on another one; the dot is still drawn
				}
			}
			LabelsAt.Add(At);
			DrawWords(At + FVector2D(11.0, -9.0), Point.Label, FLinearColor(1.0f, 1.0f, 1.0f, Shade.A));
		};
		if (Host->IsLayerOn(TEXT("tracks")))
		{
			for (const FS8KMapPoint& Point : Host->GetMarkers())
			{
				DrawPoint(Point, Point.bSelected ? FLinearColor(0.3f, 0.9f, 1.0f) : FLinearColor(0.1f, 0.6f, 0.9f));
			}
		}
		if (Host->IsLayerOn(TEXT("camps")))
		{
			for (const FS8KMapPoint& Point : Host->GetWaypoints())
			{
				DrawPoint(Point, FLinearColor(1.0f, 0.75f, 0.2f));
			}
		}
	}

	const TArray<FString> Captions = Host->GetCaptions();
	double Y = LocalSize.Y - 8.0 - 16.0 * Captions.Num();
	for (const FString& Caption : Captions)
	{
		DrawWords(FVector2D(10.0, Y), Caption, FLinearColor(1.0f, 1.0f, 1.0f, 0.9f));
		Y += 16.0;
	}
	return TextLayer;
}
