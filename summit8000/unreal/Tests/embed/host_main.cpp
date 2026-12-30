// Runs the real Embed/S8KEmbedProtocol.cpp as a small command-line host, for run.mjs.
// In, one line each:  M <widget> <json>   a page's message
//                     L <key> <text>      SetLocalState(key, text, true)
//                     C <x> <y>           SendCameraChanged from x, y
//                     K                   SendPick
//                     S <lat> <az> <el> <near day>   S8KEmbedMath::SunToTime
//                     P <id> <lat> <lon> <id> <lat> <lon>   level name and offset
//                     H <wanted> <heard> <seconds waited> <laid 0|1> <cells off the ground> <payload json>
//                         S8KEmbedHazards: what is said, and what the page is told
//                     U <base url> <edge> <0|1>   S8KEmbedMath::PageUrl
//                     W <word> ...        FS8KLevelWatch: choose <load 0|1>, fail, clear, asked, up,
//                                         repeat, frames <count> <seconds each> <busy 0|1>
//                     F msg <payload json> | run <count> <seconds each> | at <t> | stop <why> | lift <loop> <need...>
//                         FS8KFlight
// Out: S script | R <except widget> script | V key json | E type | N note | . (end of answer)
#include "ue_shim.h"
#include "S8KEmbedProtocol.h"
#include "S8KEmbedFlight.h"
#include "S8KEmbedHazards.h"
#include "S8KEmbedLevel.h"
#include "S8KEmbedMath.h"
#include <chrono>
#include <codecvt>
#include <iostream>
#include <locale>
#include <sstream>

static std::wstring_convert<std::codecvt_utf8_utf16<char16_t>, char16_t> Convert;
static std::string Utf8(const FString& T) { return Convert.to_bytes(T.S); }
static FString From(const std::string& T) { return FString(Convert.from_bytes(T)); }

int main()
{
	FS8KEmbedProtocol P;
	double Clock = 0;
	auto Script = [](const FString& T) { return "window.summit8000Receive&&window.summit8000Receive(" + Utf8(FS8KEmbedProtocol::ToJavaScriptString(T)) + ");"; };
	P.NowMs = [] { return (int64)std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count(); };
	P.OnSend = [&](const FString& T) { std::cout << "S " << Script(T) << "\n"; };
	P.OnRelay = [&](const FString& T, int32 W) { std::cout << "R " << W << " " << Script(T) << "\n"; };
	P.OnNote = [&](const FString& T) { std::cout << "N " << Utf8(T) << "\n"; };
	P.OnScene = [&](const FString& T, const TSharedPtr<FJsonObject>&) { std::cout << "E " << Utf8(T) << "\n"; };
	P.OnStateChanged = [&](const TArray<FString>& Keys) {
		for (const FString& K : Keys) { std::u16string J; ShimWrite(*P.GetState(K), J); std::cout << "V " << Utf8(K) << " " << Convert.to_bytes(J) << "\n"; } };
	FS8KLevelWatch Watch;
	FS8KFlight Fly;
	P.OnPageConnected = [] { std::cout << "C connected\n"; };
	std::string Line;
	while (std::getline(std::cin, Line)) {
		std::istringstream In(Line.substr(1));
		Clock += 0.01;
		if (Line[0] == 'M') { int W; In >> W; std::string T; std::getline(In, T); P.Receive(From(T.substr(1)), W, Clock); }
		else if (Line[0] == 'L') { std::string K, T; In >> K >> T; P.SetLocalState(From(K), MakeShared<FJsonValueString>(From(T)), true); }
		else if (Line[0] == 'C' || Line[0] == 'K') {
			double X = 0, Y = 0; In >> X >> Y;
			auto Pair = [](double A, double B) { TArray<TSharedPtr<FJsonValue>> R; R.Add(MakeShared<FJsonValueNumber>(A)); R.Add(MakeShared<FJsonValueNumber>(B)); return R; };
			TSharedPtr<FJsonObject> O = MakeShared<FJsonObject>();
			O->SetArrayField(u"positionKm", Pair(X, Y)); O->SetNumberField(u"altM", 9000);
			if (Line[0] == 'K') P.Post(u"pick", O);
			else { O->SetArrayField(u"targetKm", Pair(0, 0)); O->SetNumberField(u"targetAltM", 8000); P.SendCameraChanged(O, false); }
		}
		else if (Line[0] == 'S') { double A, B, C; int32 D, Day; double H; In >> A >> B >> C >> D; S8KEmbedMath::SunToTime(A, B, C, D, Day, H); std::cout << "V " << Day << " " << H << "\n"; }
		else if (Line[0] == 'P') { std::string A, B; S8KEmbedMath::FPeak X, Y; In >> A >> X.LatDeg >> X.LonDeg >> B >> Y.LatDeg >> Y.LonDeg; FVector2D O = S8KEmbedMath::PeakOffsetKm(X, Y); std::cout << "V " << Utf8(S8KEmbedMath::LevelName(From(A))) << " " << O.X << " " << O.Y << "\n"; }
		else if (Line[0] == 'H') {
			int Wanted, Heard, Laid, Off; double Waited; std::string T; In >> Wanted >> Heard >> Waited >> Laid >> Off; std::getline(In, T);
			TSharedPtr<FJsonObject> O; FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(From(T.substr(1))), O);
			FS8KHazardSet Set = S8KEmbedHazards::Read(O);
			if (Laid) { Set.Laid = Set.Cells.Num(); Set.OffGround = Off; }
			const char* Names[] = { "nothing", "waiting", "drawing", "failed", "partly", "none" };
			const ES8KHazardSay Said = S8KEmbedHazards::Say(Set, Wanted, Heard, Waited);
			std::cout << "V " << Names[(int)Said] << "|" << Utf8(S8KEmbedHazards::ErrorFor(Set)) << "|" << (Set.bClasses ? "classes" : "") << "|"
				<< Utf8(S8KEmbedHazards::UncheckedNote(Set, Said)) << "|" << Utf8(S8KEmbedHazards::NamesOf(u"Not checked", Set.NotChecked)) << "|" << (S8KEmbedHazards::IsColourScale(Set) ? "scale" : "") << "\n";
		}
		else if (Line[0] == 'W') {
			std::string Word; int N = 0, Busy = 0; double Each = 0; std::string News; In >> Word;
			auto Tell = [&] { if (Watch.TakeNews()) News += (News.empty() ? "" : ",") + Utf8(FString(Watch.StatusWord())) + (Watch.bCovered ? "+cover" : ""); };
			if (Word == "choose") { In >> N; Watch.Choose(u"k2", u"K2", N != 0); }
			if (Word == "fail") Watch.Fail(u"k2", u"K2", u"it is not built");
			if (Word == "clear") Watch.Clear();
			if (Word == "asked") Watch.Asked();
			if (Word == "up") Watch.LevelUp();
			if (Word == "repeat") Watch.Repeat();
			if (Word == "frames") { In >> N >> Each >> Busy; for (int I = 0; I < N; ++I) { Watch.Frame(Each, Busy != 0); Tell(); } }
			Tell();
			std::cout << "V " << News << "|" << Utf8(Watch.CoverTitle()) << "|" << Utf8(Watch.CoverNote()) << "\n";
		}
		else if (Line[0] == 'F') {
			std::string Word, Rest; In >> Word; int News = 0; std::cout.precision(12); std::cout << "V ";
			if (Word == "msg") { std::getline(In, Rest); TSharedPtr<FJsonObject> O; FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(From(Rest.substr(1))), O); Fly.Receive(O); News += Fly.TakeNews(); }
			if (Word == "run") { int N; double Each; In >> N >> Each; for (int I = 0; I < N; ++I) { Fly.Advance(Each); News += Fly.TakeNews(); } }
			if (Word == "stop") { In >> Rest; Fly.Stop(From(Rest)); News += Fly.TakeNews(); }
			if (Word == "at") { double T; In >> T; FS8KPose Q = Fly.At(T); for (double X : Q.V) std::cout << X << " "; }
			else if (Word == "lift") { int Loop; double X; In >> Loop; TArray<double> Need; while (In >> X) Need.Add(X); for (double Y : FS8KFlight::SmoothLift(Need, 0.25, 1.0, Loop != 0)) std::cout << Y << " "; }
			else std::cout << Utf8(Fly.State) << "|" << Utf8(Fly.Reason) << "|" << Fly.T << "|" << News << "|" << Fly.Length();
			std::cout << "\n";
		}
		else if (Line[0] == 'U') { std::string B, E; int L; In >> B >> E >> L; std::cout << "V " << Utf8(S8KEmbedMath::PageUrl(From(B), From(E), L != 0)) << "\n"; }
		std::cout << "." << std::endl;
	}
}
