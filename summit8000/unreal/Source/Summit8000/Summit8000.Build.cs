using UnrealBuildTool;

public class Summit8000 : ModuleRules
{
	public Summit8000(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore" });
		PrivateDependencyModuleNames.AddRange(new string[] { "WebBrowser", "Slate", "SlateCore", "Json", "Landscape" });   // Embed/: docked web panels
	}
}
