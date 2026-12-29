using UnrealBuildTool;

public class Summit8000Target : TargetRules
{
	public Summit8000Target(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("Summit8000");
	}
}
