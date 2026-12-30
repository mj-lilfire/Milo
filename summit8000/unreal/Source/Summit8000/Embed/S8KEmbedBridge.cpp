#include "S8KEmbedBridge.h"

#include "Async/Async.h"

void US8KEmbedBridge::PostMessage(FString Text)
{
	if (IsInGameThread())
	{
		if (OnMessage)
		{
			OnMessage(Text, WidgetIndex);
		}
		return;
	}
	// Not expected, but which thread the browser calls on is not documented.
	TWeakObjectPtr<US8KEmbedBridge> WeakThis(this);
	AsyncTask(ENamedThreads::GameThread, [WeakThis, Text]()
	{
		US8KEmbedBridge* Self = WeakThis.Get();
		if (Self && Self->OnMessage)
		{
			Self->OnMessage(Text, Self->WidgetIndex);
		}
	});
}
