#pragma once

#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/DeclarativeSyntaxSupport.h"
#include "Widgets/SLeafWidget.h"

class US8KEmbedSubsystem;

/**
 * Draws the route, camps and team markers over the 3D view. Each point has been placed on the
 * level's own ground, so it stays on the mountain as the camera moves; the drawing itself is flat,
 * which keeps lines and text the same size at any distance and needs no materials.
 */
class SS8KMapOverlay : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SS8KMapOverlay) {}
	SLATE_END_ARGS()

	void Construct(const FArguments& InArgs, US8KEmbedSubsystem* InOwner);

	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& AllottedGeometry, const FSlateRect& MyCullingRect,
		FSlateWindowElementList& OutDrawElements, int32 LayerId, const FWidgetStyle& InWidgetStyle, bool bParentEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float LayoutScaleMultiplier) const override;

private:
	TWeakObjectPtr<US8KEmbedSubsystem> Owner;

	/** The dark plate behind every word: 10 px corners. */
	FSlateBrush Plate;
	/** Marks have a coloured rim; [0] in sight, [1] behind terrain. */
	FSlateBrush PersonMark[2];
	FSlateBrush CampMark[2];
};
