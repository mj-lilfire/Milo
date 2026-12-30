#pragma once

#include "CoreMinimal.h"
#include "UObject/Object.h"
#include "S8KEmbedBridge.generated.h"

// Windows headers define PostMessage as a macro, which would rename the function below.
#undef PostMessage

/**
 * The object a web panel sees as window.ue.summit8000. One per panel, so the host knows which
 * panel a message came from. The page calls window.ue.summit8000.postmessage(jsonText).
 */
UCLASS()
class US8KEmbedBridge : public UObject
{
	GENERATED_BODY()

public:
	int32 WidgetIndex = INDEX_NONE;

	/** Receives (text, widget index), on the game thread. */
	TFunction<void(const FString&, int32)> OnMessage;

	UFUNCTION()
	void PostMessage(FString Text);
};
