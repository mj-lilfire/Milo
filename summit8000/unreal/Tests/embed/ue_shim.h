// Just enough stand-ins for Unreal's core and JSON types to compile Embed/S8KEmbedProtocol.cpp and
// S8KEmbedMath.h outside Unreal. Test aid only: it shows that the logic is right, not that the
// files compile against the real engine.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <functional>
#include <initializer_list>
#include <limits>
#include <map>
#include <memory>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

using uint8 = uint8_t; using int32 = int32_t; using int64 = int64_t; using TCHAR = char16_t;
#define TEXT(x) u##x
#define UE_DOUBLE_PI 3.141592653589793238462643383279502884
enum { INDEX_NONE = -1 };
struct ESearchCase { enum Type { CaseSensitive, IgnoreCase }; };

struct FStringView : std::u16string_view { using std::u16string_view::u16string_view; };
struct FString {
	std::u16string S;
	FString() = default;
	FString(const TCHAR* T) : S(T) {}
	FString(std::u16string T) : S(std::move(T)) {}
	int32 Len() const { return (int32)S.size(); }
	bool IsEmpty() const { return S.empty(); }
	TCHAR operator[](int32 I) const { return S[I]; }
	void Reserve(int32 N) { S.reserve(N); }
	void AppendChar(TCHAR C) { S.push_back(C); }
	FString Left(int32 N) const { return FString(S.substr(0, N)); }
	operator FStringView() const { FStringView V(S.data(), S.size()); return V; }
	// Like Unreal's, == ignores ASCII case.
	int32 Compare(const FString& O, ESearchCase::Type C = ESearchCase::CaseSensitive) const {
		return C == ESearchCase::CaseSensitive ? S.compare(O.S) : Fold().compare(O.Fold()); }
	std::u16string Fold() const { std::u16string R = S; for (auto& C : R) if (C >= 'A' && C <= 'Z') C += 32; return R; }
	bool operator==(const FString& O) const { return Fold() == O.Fold(); }
	bool operator!=(const FString& O) const { return !(*this == O); }
	bool operator<(const FString& O) const { return Fold() < O.Fold(); }
	FString operator+(const FString& O) const { return FString(S + O.S); }
	// Whole numbers only (%d), which is all the tested code needs.
	template <class... A> static FString Printf(const TCHAR* Format, A... Values) {
		std::u16string F(Format), R; std::vector<long long> L{ (long long)Values... }; size_t N = 0;
		for (size_t I = 0; I < F.size(); ++I) {
			if (F[I] == u'%' && I + 1 < F.size() && F[I + 1] == u'd') { for (char C : std::to_string(L.at(N++))) R += (char16_t)C; ++I; } else R += F[I]; }
		return FString(R); }
};
struct FVector { double X, Y, Z; FVector(double A, double B, double C) : X(A), Y(B), Z(C) {} };
struct FVector2D { double X, Y; FVector2D(double A, double B) : X(A), Y(B) {} };

template <class T> using TFunction = std::function<T>;
template <class T> struct TNumericLimits { static T Max() { return std::numeric_limits<T>::max(); } };
template <class T> struct TArray : std::vector<T> {
	using std::vector<T>::vector;
	int32 Num() const { return (int32)this->size(); }
	void Add(const T& V) { this->push_back(V); }
	void Reserve(int32 N) { this->reserve(N); }
	void Reset() { this->clear(); }
	const T& Last() const { return this->back(); }
};
template <class K, class V> struct TPair { K Key; V Value; };
template <class K, class V> struct TMap {
	std::vector<TPair<K, V>> Items;
	V* Find(const K& Key) { for (auto& P : Items) if (P.Key == Key) return &P.Value; return nullptr; }
	const V* Find(const K& Key) const { return const_cast<TMap*>(this)->Find(Key); }
	const V& FindChecked(const K& Key) const { return *Find(Key); }
	bool Contains(const K& Key) const { return Find(Key) != nullptr; }
	V& FindOrAdd(const K& Key) { if (V* F = Find(Key)) return *F; Items.push_back({ Key, V() }); return Items.back().Value; }
	void Add(const K& Key, const V& Value) { FindOrAdd(Key) = Value; }
	void Remove(const K& Key) { for (size_t I = 0; I < Items.size(); ++I) if (Items[I].Key == Key) { Items.erase(Items.begin() + I); return; } }
	int32 Num() const { return (int32)Items.size(); }
	auto begin() const { return Items.begin(); } auto end() const { return Items.end(); }
};
template <class T> struct TSharedRef;
template <class T> struct TSharedPtr {
	std::shared_ptr<T> P;
	TSharedPtr() = default; TSharedPtr(std::nullptr_t) {}
	template <class U> TSharedPtr(const TSharedPtr<U>& O) : P(O.P) {}
	template <class U> TSharedPtr(const TSharedRef<U>& O) : P(O.P) {}
	bool IsValid() const { return (bool)P; }
	T* operator->() const { return P.get(); } T& operator*() const { return *P; }
};
template <class T> struct TSharedRef {
	std::shared_ptr<T> P;
	template <class U> TSharedRef(const TSharedRef<U>& O) : P(O.P) {}
	explicit TSharedRef(std::shared_ptr<T> O) : P(std::move(O)) {}
	T* operator->() const { return P.get(); }
};
template <class T, class... A> TSharedRef<T> MakeShared(A&&... Args) { return TSharedRef<T>(std::make_shared<T>(std::forward<A>(Args)...)); }

struct FMath {
	template <class T> static T Min(T A, T B) { return A < B ? A : B; }
	template <class T> static T Max(T A, T B) { return A > B ? A : B; }
	template <class T> static T Clamp(T V, T A, T B) { return V < A ? A : V > B ? B : V; }
	static double Sin(double V) { return std::sin(V); } static double Cos(double V) { return std::cos(V); }
	static double Tan(double V) { return std::tan(V); }
	static double Asin(double V) { return std::asin(V); } static double Atan2(double A, double B) { return std::atan2(A, B); }
	static double Fmod(double A, double B) { return std::fmod(A, B); } static double Abs(double V) { return std::fabs(V); }
	static double DegreesToRadians(double V) { return V * UE_DOUBLE_PI / 180.0; } static double RadiansToDegrees(double V) { return V * 180.0 / UE_DOUBLE_PI; }
	static int32 FloorToInt32(double V) { return (int32)std::floor(V); }
	static int32 RoundToInt32(double V) { return (int32)std::floor(V + 0.5); }
};

enum class EJson { None, Null, String, Number, Boolean, Array, Object };
struct FJsonObject;
struct FJsonValue {
	EJson Type = EJson::Null; double N = 0; bool B = false; FString T;
	TArray<TSharedPtr<FJsonValue>> A; TSharedPtr<FJsonObject> O;
	double AsNumber() const { return N; } bool AsBool() const { return B; } FString AsString() const { return T; }
	const TArray<TSharedPtr<FJsonValue>>& AsArray() const { return A; } const TSharedPtr<FJsonObject>& AsObject() const { return O; }
};
struct FJsonValueNull : FJsonValue {};
struct FJsonValueNumber : FJsonValue { FJsonValueNumber(double V) { Type = EJson::Number; N = V; } };
struct FJsonValueBoolean : FJsonValue { FJsonValueBoolean(bool V) { Type = EJson::Boolean; B = V; } };
struct FJsonValueString : FJsonValue { FJsonValueString(const FString& V) { Type = EJson::String; T = V; } };
struct FJsonValueArray : FJsonValue { FJsonValueArray(const TArray<TSharedPtr<FJsonValue>>& V) { Type = EJson::Array; A = V; } };
struct FJsonValueObject : FJsonValue { FJsonValueObject(TSharedPtr<FJsonObject> V) { Type = EJson::Object; O = V; } };
struct FJsonObject {
	std::vector<std::pair<std::u16string, TSharedPtr<FJsonValue>>> F;
	TSharedPtr<FJsonValue> TryGetField(FStringView K) const { for (auto& P : F) if (P.first == K) return P.second; return nullptr; }
	template <EJson J> bool HasTypedField(FStringView K) const { auto V = TryGetField(K); return V.IsValid() && V->Type == J; }
	double GetNumberField(FStringView K) const { return TryGetField(K)->N; }
	bool GetBoolField(FStringView K) const { return TryGetField(K)->B; }
	FString GetStringField(FStringView K) const { return TryGetField(K)->T; }
	const TArray<TSharedPtr<FJsonValue>>& GetArrayField(FStringView K) const { return TryGetField(K)->A; }
	const TSharedPtr<FJsonObject>& GetObjectField(FStringView K) const { return TryGetField(K)->O; }
	void SetField(const FString& K, const TSharedPtr<FJsonValue>& V) { for (auto& P : F) if (P.first == K.S) { P.second = V; return; } F.push_back({ K.S, V }); }
	void SetNumberField(const FString& K, double V) { SetField(K, MakeShared<FJsonValueNumber>(V)); }
	void SetBoolField(const FString& K, bool V) { SetField(K, MakeShared<FJsonValueBoolean>(V)); }
	void SetStringField(const FString& K, const FString& V) { SetField(K, MakeShared<FJsonValueString>(V)); }
	void SetArrayField(const FString& K, const TArray<TSharedPtr<FJsonValue>>& V) { SetField(K, MakeShared<FJsonValueArray>(V)); }
	void SetObjectField(const FString& K, const TSharedPtr<FJsonObject>& V) { SetField(K, MakeShared<FJsonValueObject>(V)); }
};

struct ShimParser {
	const std::u16string& S; size_t I = 0; bool Ok = true;
	void Skip() { while (I < S.size() && (S[I] == ' ' || S[I] == '\n' || S[I] == '\r' || S[I] == '\t')) ++I; }
	bool Eat(char16_t C) { Skip(); if (I < S.size() && S[I] == C) { ++I; return true; } return false; }
	bool Word(const char16_t* W) { size_t L = std::u16string(W).size(); if (S.compare(I, L, W) == 0) { I += L; return true; } return Ok = false; }
	std::u16string Str() {
		std::u16string R; if (!Eat('"')) { Ok = false; return R; }
		while (I < S.size() && S[I] != '"') {
			char16_t C = S[I++];
			if (C == '\\' && I < S.size()) {
				char16_t E = S[I++];
				if (E == 'u') { int V = 0; for (int K = 0; K < 4 && I < S.size(); ++K) { char16_t H = S[I++]; V = V * 16 + (H <= '9' ? H - '0' : (H | 32) - 'a' + 10); } C = (char16_t)V; }
				else C = E == 'n' ? '\n' : E == 't' ? '\t' : E == 'r' ? '\r' : E == 'b' ? '\b' : E == 'f' ? '\f' : E;
			}
			R.push_back(C);
		}
		if (I >= S.size()) Ok = false; else ++I;
		return R;
	}
	TSharedPtr<FJsonValue> Value() {
		Skip(); if (I >= S.size()) { Ok = false; return nullptr; }
		char16_t C = S[I];
		if (C == '{') { ++I; auto O = MakeShared<FJsonObject>(); if (!Eat('}')) { do { Skip(); auto K = Str(); if (!Eat(':')) Ok = false; if (!Ok) return nullptr; O->SetField(FString(K), Value()); } while (Ok && Eat(',')); Ok = Ok && Eat('}'); } return MakeShared<FJsonValueObject>(TSharedPtr<FJsonObject>(O)); }
		if (C == '[') { ++I; TArray<TSharedPtr<FJsonValue>> A; if (!Eat(']')) { do A.Add(Value()); while (Ok && Eat(',')); Ok = Ok && Eat(']'); } return MakeShared<FJsonValueArray>(A); }
		if (C == '"') return MakeShared<FJsonValueString>(FString(Str()));
		if (C == 't') { Word(u"true"); return MakeShared<FJsonValueBoolean>(true); }
		if (C == 'f') { Word(u"false"); return MakeShared<FJsonValueBoolean>(false); }
		if (C == 'n') { Word(u"null"); return MakeShared<FJsonValueNull>(); }
		std::string N; while (I < S.size() && (std::isdigit(S[I]) || S[I] == '-' || S[I] == '+' || S[I] == '.' || S[I] == 'e' || S[I] == 'E')) N.push_back((char)S[I++]);
		if (N.empty()) { Ok = false; return nullptr; }
		return MakeShared<FJsonValueNumber>(std::stod(N));
	}
};
inline void ShimWrite(const FJsonValue& V, std::u16string& Out);
inline void ShimWriteStr(const std::u16string& T, std::u16string& Out) {
	Out += u'"'; for (char16_t C : T) { if (C == '"' || C == '\\') { Out += u'\\'; Out += C; } else if (C < 32) { char B[8]; snprintf(B, 8, "\\u%04x", C); for (char* P = B; *P; ++P) Out += *P; } else Out += C; } Out += u'"'; }
inline void ShimWriteObj(const FJsonObject& O, std::u16string& Out) { Out += u'{'; bool First = true; for (auto& P : O.F) { if (!First) Out += u','; First = false; ShimWriteStr(P.first, Out); Out += u':'; ShimWrite(*P.second, Out); } Out += u'}'; }
inline void ShimWrite(const FJsonValue& V, std::u16string& Out) {
	switch (V.Type) {
	case EJson::String: ShimWriteStr(V.T.S, Out); break;
	case EJson::Number: { char B[40]; snprintf(B, 40, "%.17g", V.N); for (char* P = B; *P; ++P) Out += *P; break; }
	case EJson::Boolean: Out += V.B ? u"true" : u"false"; break;
	case EJson::Array: { Out += u'['; bool First = true; for (auto& E : V.A) { if (!First) Out += u','; First = false; ShimWrite(*E, Out); } Out += u']'; break; }
	case EJson::Object: ShimWriteObj(*V.O, Out); break;
	default: Out += u"null";
	}
}
template <class C> struct TCondensedJsonPrintPolicy {};
template <class C, class P = void> struct TJsonWriter { FString* Out; };
template <class C, class P = void> struct TJsonWriterFactory { static TSharedRef<TJsonWriter<C, P>> Create(FString* O) { auto W = std::make_shared<TJsonWriter<C, P>>(); W->Out = O; return TSharedRef<TJsonWriter<C, P>>(W); } };
template <class C = TCHAR> struct TJsonReader { FString Text; };
template <class C = TCHAR> struct TJsonReaderFactory { static TSharedRef<TJsonReader<C>> Create(const FString& T) { auto R = std::make_shared<TJsonReader<C>>(); R->Text = T; return TSharedRef<TJsonReader<C>>(R); } };
struct FJsonSerializer {
	template <class C> static bool Deserialize(const TSharedRef<TJsonReader<C>>& R, TSharedPtr<FJsonObject>& Out) {
		ShimParser P{ R->Text.S }; auto V = P.Value(); P.Skip();
		if (!P.Ok || P.I != R->Text.S.size() || !V.IsValid() || V->Type != EJson::Object) { return false; } Out = V->O; return true; }
	template <class C, class P> static bool Serialize(const TSharedRef<FJsonObject>& O, const TSharedRef<TJsonWriter<C, P>>& W) { ShimWriteObj(*O.P, W->Out->S); return true; }
};
