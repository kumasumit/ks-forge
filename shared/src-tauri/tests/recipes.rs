use std::fs;

// issue: FG-006
#[test]
fn rejects_crafted_package_json_script_and_makefile_target_names() {
    let d = std::env::temp_dir().join(format!("ksforge-recipes-safe-it-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    fs::write(
        d.join("package.json"),
        r#"{"scripts":{
            "dev":"vite",
            "test:unit":"vitest",
            "build.prod":"vite build",
            "ci/check":"npm test",
            "@scope/task":"echo ok",
            "foo; echo pwned":"echo bad",
            "a && b":"echo bad",
            "$(id)":"echo bad",
            "`id`":"echo bad",
            "--flag":"echo bad",
            "bad space":"echo bad",
            "a|b":"echo bad",
            "a\"b":"echo bad",
            "a'b":"echo bad"
        }}"#,
    )
    .unwrap();
    fs::write(
        d.join("Makefile"),
        "lint: ## Safe target\n\techo lint\nfoo;evil: ## Bad\n\techo bad\n--opt: ## Bad flag\n\techo bad\n",
    )
    .unwrap();

    let res = ks_forge_lib::recipes::discover(d.to_str().unwrap());
    let npm_cmds: Vec<_> = res.recipes.iter().filter(|r| r.source == "npm").map(|r| r.command.as_str()).collect();
    assert_eq!(
        npm_cmds,
        vec!["npm run @scope/task", "npm run build.prod", "npm run ci/check", "npm run dev", "npm run test:unit"]
    );
    let make_cmds: Vec<_> = res.recipes.iter().filter(|r| r.source == "make").map(|r| r.command.as_str()).collect();
    assert_eq!(make_cmds, vec!["make lint"]);
    let _ = fs::remove_dir_all(&d);
}
