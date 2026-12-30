#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

/** Who wrote a shared value, and when: higher Seq wins, then the later Source in plain string order. */
struct FS8KStamp
{
	int64 Seq = 0;
	FString Source;
};

struct FS8KPeer
{
	FString Role;
	bool bReady = false;
	double LastSeenSeconds = 0.0;
};

/**
 * The host half of the bridge protocol in unreal/BRIDGE.md. Plain C++: no widgets, no world, so
 * it can be tested on its own (unreal/Tests/embed runs it against the web tool's bridge.js).
 * Call everything on the game thread.
 */
class FS8KEmbedProtocol
{
public:
	/** Deliver JSON text to every page. */
	TFunction<void(const FString& Text)> OnSend;
	/** Hub duty: deliver a page's text, unchanged, to every page except the one it came from. */
	TFunction<void(const FString& Text, int32 FromWidget)> OnRelay;
	/** Shared values a page changed, already stored in State. */
	TFunction<void(const TArray<FString>& Keys)> OnStateChanged;
	/** route, markers, hazardCells or viewportRect. */
	TFunction<void(const FString& Type, const TSharedPtr<FJsonObject>& Payload)> OnScene;
	/** A page has just connected and has been answered. */
	TFunction<void()> OnPageConnected;
	/** Something was dropped or went wrong; for the log. */
	TFunction<void(const FString& Note)> OnNote;
	/** Milliseconds since 1970-01-01 UTC. */
	TFunction<int64()> NowMs;

	/** Handle one message a page sent. NowSeconds is any steady clock. */
	void Receive(const FString& Text, int32 FromWidget, double NowSeconds);

	/** Send one message to every page. */
	void Post(const FString& Type, const TSharedPtr<FJsonObject>& Payload);

	/** A value the user changed inside Unreal. Stores it, and sends it when bSend is true. */
	void SetLocalState(const FString& Key, const TSharedPtr<FJsonValue>& Value, bool bSend);

	/** cameraChanged. Camera has positionKm, altM, targetKm and targetAltM. */
	void SendCameraChanged(const TSharedPtr<FJsonObject>& Camera, bool bMoving);

	/** True while a page has been heard from in the last 16 seconds. */
	bool HasLivePage(double NowSeconds) const;

	/** The stored value of a shared key, or null. */
	TSharedPtr<FJsonValue> GetState(const FString& Key) const;

	/** The text as a quoted JavaScript string, safe to paste into a script. */
	static FString ToJavaScriptString(const FString& Text);

	int64 GetSeq() const { return Seq; }

private:
	int64 Seq = 0;
	TMap<FString, FS8KPeer> Peers;
	TMap<FString, TSharedPtr<FJsonValue>> State;
	TMap<FString, FS8KStamp> Stamps;

	void Note(const FString& Text) const;
	void PostHello();
	void PostSnapshot();
	void ReceiveState(const TSharedPtr<FJsonObject>& Payload, int64 MessageSeq, const FString& Source);
	bool WriteState(const FString& Key, const TSharedPtr<FJsonValue>& Value, const FS8KStamp& Stamp);
};
