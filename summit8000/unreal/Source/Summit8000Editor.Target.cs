using UnrealBuildTool;

public class Summit8000EditorTarget : TargetRules
{
	public Summit8000EditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("Summit8000");
	}
}
