#include "S8KEmbedProtocol.h"

#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

namespace S8KEmbedProtocolPrivate
{
	static const int32 MaxChars = 1024 * 1024;
	static const int64 MaxSeq = (int64)1 << 50;
	static const int64 MaxSeqJump = (int64)1 << 32;
	static const double PeerTimeoutSeconds = 16.0;
	static const int32 MaxPeers = 16;
	static const TCHAR* const OwnSource = TEXT("unreal");

	static const TCHAR* StateKeys[] = {
		TEXT("peakId"), TEXT("routeId"), TEXT("now"), TEXT("selectedMemberId"),
		TEXT("layers"), TEXT("camera"), TEXT("sun"), TEXT("weatherScenario") };

	/** 1 to 64 characters of A-Z a-z 0-9 _ . : - */
	static bool IsSourceId(const FString& Id)
	{
		if (Id.Len() < 1 || Id.Len() > 64)
		{
			return false;
		}
		for (int32 i = 0; i < Id.Len(); ++i)
		{
			const TCHAR C = Id[i];
			const bool bOk = (C >= 'A' && C <= 'Z') || (C >= 'a' && C <= 'z') || (C >= '0' && C <= '9')
				|| C == '_' || C == '.' || C == ':' || C == '-';
			if (!bOk)
			{
				return false;
			}
		}
		return true;
	}

	/** A JSON number that is a whole number from 0 to Max. */
	static bool ReadWhole(double Number, int64 Max, int64& Out)
	{
		if (!(Number >= 0.0) || Number > (double)Max)
		{
			return false;
		}
		Out = (int64)Number;
		return (double)Out == Number;
	}

	/** FString's own == ignores case, which would confuse two sources; this does not. */
	static bool SameText(const FString& A, const FString& B)
	{
		return A.Compare(B, ESearchCase::CaseSensitive) == 0;
	}

	static bool IsNewer(const FS8KStamp& A, const FS8KStamp& B)
	{
		return A.Seq > B.Seq || (A.Seq == B.Seq && A.Source.Compare(B.Source, ESearchCase::CaseSensitive) > 0);
	}

	/** Only the JSON type is checked here; readers of the value check the rest. */
	static bool HasRightType(const FString& Key, const TSharedPtr<FJsonValue>& Value)
	{
		if (!Value.IsValid())
		{
			return false;
		}
		if (Key == TEXT("layers"))
		{
			return Value->Type == EJson::Object;
		}
		if (Value->Type == EJson::Null)
		{
			return true;
		}
		if (Key == TEXT("camera") || Key == TEXT("sun"))
		{
			return Value->Type == EJson::Object;
		}
		return Value->Type == EJson::String;
	}
}

void FS8KEmbedProtocol::Note(const FString& Text) const
{
	if (OnNote)
	{
		OnNote(Text);
	}
}

void FS8KEmbedProtocol::Post(const FString& Type, const TSharedPtr<FJsonObject>& Payload)
{
	using namespace S8KEmbedProtocolPrivate;
	// Every message takes the next number, above everything sent and everything accepted so far.
	Seq = FMath::Min<int64>(Seq + 1, MaxSeq);

	TSharedRef<FJsonObject> Envelope = MakeShared<FJsonObject>();
	Envelope->SetNumberField(TEXT("v"), 1);
	Envelope->SetStringField(TEXT("type"), Type);
	Envelope->SetNumberField(TEXT("seq"), (double)Seq);
	Envelope->SetStringField(TEXT("source"), OwnSource);
	Envelope->SetNumberField(TEXT("time"), NowMs ? (double)NowMs() : 0.0);
	Envelope->SetObjectField(TEXT("payload"), Payload.IsValid() ? Payload : TSharedPtr<FJsonObject>(MakeShared<FJsonObject>()));

	FString Text;
	TSharedRef<TJsonWriter<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>> Writer =
		TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Text);
	if (!FJsonSerializer::Serialize(Envelope, Writer))
	{
		Note(TEXT("could not write a message as JSON"));
		return;
	}
	if (OnSend)
	{
		OnSend(Text);
	}
}

void FS8KEmbedProtocol::PostHello()
{
	TSharedPtr<FJsonObject> Hello = MakeShared<FJsonObject>();
	Hello->SetStringField(TEXT("role"), TEXT("viewer"));
	TArray<TSharedPtr<FJsonValue>> Capabilities;
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("pick")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("cameraChanged")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("viewportRect")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("glassRects")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("glassBlur")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("cloudLook")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("hazardClass")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("level")));
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("flight")));
	// A promise: both hazard warning lines are on screen whenever the layer is on. The page leaves
	// out its own on the strength of it. Do not list this unless GetCaptions keeps it true.
	Capabilities.Add(MakeShared<FJsonValueString>(TEXT("hazardNotes")));
	Hello->SetArrayField(TEXT("capabilities"), Capabilities);
	Hello->SetNumberField(TEXT("protocol"), 1);
	Hello->SetBoolField(TEXT("reply"), true);
	Hello->SetStringField(TEXT("app"), TEXT("summit8000-unreal"));
	Post(TEXT("hello"), Hello);
}

void FS8KEmbedProtocol::PostSnapshot()
{
	if (State.Num() == 0)
	{
		return;
	}
	TSharedPtr<FJsonObject> Patch = MakeShared<FJsonObject>();
	TSharedPtr<FJsonObject> StampObject = MakeShared<FJsonObject>();
	for (const TPair<FString, TSharedPtr<FJsonValue>>& Pair : State)
	{
		const FS8KStamp& Stamp = Stamps.FindChecked(Pair.Key);
		Patch->SetField(Pair.Key, Pair.Value);
		TArray<TSharedPtr<FJsonValue>> StampPair;
		StampPair.Add(MakeShared<FJsonValueNumber>((double)Stamp.Seq));
		StampPair.Add(MakeShared<FJsonValueString>(Stamp.Source));
		StampObject->SetArrayField(Pair.Key, StampPair);
	}
	TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
	Payload->SetObjectField(TEXT("patch"), Patch);
	Payload->SetObjectField(TEXT("stamps"), StampObject);
	Payload->SetBoolField(TEXT("snapshot"), true);
	Post(TEXT("state"), Payload);
}

void FS8KEmbedProtocol::Receive(const FString& Text, int32 FromWidget, double NowSeconds)
{
	using namespace S8KEmbedProtocolPrivate;
	if (Text.Len() > MaxChars)
	{
		Note(TEXT("dropped a message: too large"));
		return;
	}
	TSharedPtr<FJsonObject> Message;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Text), Message) || !Message.IsValid())
	{
		Note(TEXT("dropped a message: not JSON"));
		return;
	}
	int64 Version = 0;
	int64 MessageSeq = 0;
	if (!Message->HasTypedField<EJson::Number>(TEXT("v")) || !ReadWhole(Message->GetNumberField(TEXT("v")), 1, Version) || Version != 1
		|| !Message->HasTypedField<EJson::String>(TEXT("type"))
		|| !Message->HasTypedField<EJson::String>(TEXT("source"))
		|| !Message->HasTypedField<EJson::Number>(TEXT("seq")) || !ReadWhole(Message->GetNumberField(TEXT("seq")), MaxSeq, MessageSeq))
	{
		Note(TEXT("dropped a message: not a version 1 message"));
		return;
	}
	const FString Type = Message->GetStringField(TEXT("type"));
	const FString Source = Message->GetStringField(TEXT("source"));
	if (!IsSourceId(Source) || SameText(Source, OwnSource))
	{
		Note(TEXT("dropped a message: bad source"));
		return;
	}
	// A number far above our own is not believed: the message is dropped and the number not adopted.
	if (MessageSeq - Seq > MaxSeqJump)
	{
		Note(TEXT("dropped a message: seq is too far above ours"));
		return;
	}

	if (OnRelay)
	{
		OnRelay(Text, FromWidget);
	}
	Seq = FMath::Max(Seq, MessageSeq);

	TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
	if (Message->HasTypedField<EJson::Object>(TEXT("payload")))
	{
		Payload = Message->GetObjectField(TEXT("payload"));
	}

	if (!Peers.Contains(Source) && Peers.Num() >= MaxPeers)
	{
		FString Oldest;
		double OldestSeen = TNumericLimits<double>::Max();
		for (const TPair<FString, FS8KPeer>& Pair : Peers)
		{
			if (Pair.Value.LastSeenSeconds < OldestSeen)
			{
				OldestSeen = Pair.Value.LastSeenSeconds;
				Oldest = Pair.Key;
			}
		}
		Peers.Remove(Oldest);
	}
	FS8KPeer& Peer = Peers.FindOrAdd(Source);
	Peer.LastSeenSeconds = NowSeconds;

	if (Type == TEXT("hello"))
	{
		if (Payload->HasTypedField<EJson::String>(TEXT("role")))
		{
			Peer.Role = Payload->GetStringField(TEXT("role"));
		}
		const bool bReply = Payload->HasTypedField<EJson::Boolean>(TEXT("reply")) && Payload->GetBoolField(TEXT("reply"));
		if (!bReply)
		{
			Peer.bReady = false;
			PostHello();
			Post(TEXT("ready"), nullptr);
			// A page that has just loaded starts from its own defaults. This gives it the values in
			// force, each under the stamp it already had, so it changes nothing for anyone else.
			PostSnapshot();
			if (OnPageConnected)
			{
				OnPageConnected();
			}
		}
	}
	else if (Type == TEXT("ready"))
	{
		Peer.bReady = true;
	}
	else if (Type == TEXT("ping"))
	{
		Post(TEXT("pong"), Payload);
	}
	else if (Type == TEXT("state"))
	{
		ReceiveState(Payload, MessageSeq, Source);
	}
	else if (Type == TEXT("route") || Type == TEXT("markers") || Type == TEXT("hazardCells") || Type == TEXT("viewportRect") || Type == TEXT("glassRects")
		|| Type == TEXT("cloudLook") || Type == TEXT("flight"))
	{
		if (OnScene)
		{
			OnScene(Type, Payload);
		}
	}
	else if (Type == TEXT("error") && Payload->HasTypedField<EJson::String>(TEXT("message")))
	{
		Note(FString(TEXT("a page reports: ")) + Payload->GetStringField(TEXT("message")).Left(500));
	}
	// Any other type is ignored, as the protocol asks.
}

void FS8KEmbedProtocol::ReceiveState(const TSharedPtr<FJsonObject>& Payload, int64 MessageSeq, const FString& Source)
{
	using namespace S8KEmbedProtocolPrivate;
	if (!Payload->HasTypedField<EJson::Object>(TEXT("patch")))
	{
		return;
	}
	const TSharedPtr<FJsonObject> Patch = Payload->GetObjectField(TEXT("patch"));
	TSharedPtr<FJsonObject> StampObject;
	if (Payload->HasTypedField<EJson::Object>(TEXT("stamps")))
	{
		StampObject = Payload->GetObjectField(TEXT("stamps"));
	}

	TArray<FString> Changed;
	for (const TCHAR* KeyText : StateKeys)
	{
		const FString Key(KeyText);
		const TSharedPtr<FJsonValue> Value = Patch->TryGetField(Key);
		if (!HasRightType(Key, Value))
		{
			continue;
		}
		FS8KStamp Stamp;
		Stamp.Seq = MessageSeq;
		Stamp.Source = Source;
		if (StampObject.IsValid() && StampObject->HasTypedField<EJson::Array>(Key))
		{
			const TArray<TSharedPtr<FJsonValue>>& Given = StampObject->GetArrayField(Key);
			int64 GivenSeq = 0;
			if (Given.Num() == 2 && Given[0]->Type == EJson::Number && Given[1]->Type == EJson::String
				&& ReadWhole(Given[0]->AsNumber(), MessageSeq, GivenSeq) && IsSourceId(Given[1]->AsString()))
			{
				Stamp.Seq = GivenSeq;
				Stamp.Source = Given[1]->AsString();
			}
		}
		if (WriteState(Key, Value, Stamp))
		{
			Changed.Add(Key);
		}
	}
	if (Changed.Num() > 0 && OnStateChanged)
	{
		OnStateChanged(Changed);
	}
}

bool FS8KEmbedProtocol::WriteState(const FString& Key, const TSharedPtr<FJsonValue>& Value, const FS8KStamp& Stamp)
{
	const FS8KStamp* Held = Stamps.Find(Key);
	if (Held && !S8KEmbedProtocolPrivate::IsNewer(Stamp, *Held))
	{
		return false;
	}
	Stamps.Add(Key, Stamp);
	State.Add(Key, Value);
	return true;
}

void FS8KEmbedProtocol::SetLocalState(const FString& Key, const TSharedPtr<FJsonValue>& Value, bool bSend)
{
	FS8KStamp Stamp;
	Stamp.Source = S8KEmbedProtocolPrivate::OwnSource;
	if (bSend)
	{
		TSharedPtr<FJsonObject> Patch = MakeShared<FJsonObject>();
		Patch->SetField(Key, Value);
		TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
		Payload->SetObjectField(TEXT("patch"), Patch);
		Post(TEXT("state"), Payload);
	}
	else
	{
		Seq += 1;
	}
	Stamp.Seq = Seq;
	WriteState(Key, Value, Stamp);
}

void FS8KEmbedProtocol::SendCameraChanged(const TSharedPtr<FJsonObject>& Camera, bool bMoving)
{
	TSharedPtr<FJsonObject> Payload = MakeShared<FJsonObject>();
	for (const TCHAR* Field : { TEXT("positionKm"), TEXT("altM"), TEXT("targetKm"), TEXT("targetAltM") })
	{
		Payload->SetField(Field, Camera->TryGetField(Field));
	}
	Payload->SetBoolField(TEXT("moving"), bMoving);
	Post(TEXT("cameraChanged"), Payload);

	FS8KStamp Stamp;
	Stamp.Seq = Seq;
	Stamp.Source = S8KEmbedProtocolPrivate::OwnSource;
	WriteState(TEXT("camera"), MakeShared<FJsonValueObject>(Camera), Stamp);
}

bool FS8KEmbedProtocol::HasLivePage(double NowSeconds) const
{
	for (const TPair<FString, FS8KPeer>& Pair : Peers)
	{
		if (Pair.Value.bReady && NowSeconds - Pair.Value.LastSeenSeconds < S8KEmbedProtocolPrivate::PeerTimeoutSeconds)
		{
			return true;
		}
	}
	return false;
}

TSharedPtr<FJsonValue> FS8KEmbedProtocol::GetState(const FString& Key) const
{
	const TSharedPtr<FJsonValue>* Found = State.Find(Key);
	return Found ? *Found : TSharedPtr<FJsonValue>();
}

FString FS8KEmbedProtocol::ToJavaScriptString(const FString& Text)
{
	static const TCHAR Hex[] = TEXT("0123456789abcdef");
	FString Out;
	Out.Reserve(Text.Len() + Text.Len() / 4 + 2);
	Out.AppendChar(TEXT('"'));
	for (int32 i = 0; i < Text.Len(); ++i)
	{
		const TCHAR C = Text[i];
		if (C == TEXT('"') || C == TEXT('\\'))
		{
			Out.AppendChar(TEXT('\\'));
			Out.AppendChar(C);
		}
		else if (C < 0x20 || C == 0x2028 || C == 0x2029)
		{
			Out.AppendChar(TEXT('\\'));
			Out.AppendChar(TEXT('u'));
			Out.AppendChar(Hex[(C >> 12) & 15]);
			Out.AppendChar(Hex[(C >> 8) & 15]);
			Out.AppendChar(Hex[(C >> 4) & 15]);
			Out.AppendChar(Hex[C & 15]);
		}
		else
		{
			Out.AppendChar(C);
		}
	}
	Out.AppendChar(TEXT('"'));
	return Out;
}
