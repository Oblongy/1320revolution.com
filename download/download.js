// The links work without this. It only says how new and how big the build is.
fetch("https://api.github.com/repos/Oblongy/1320revolution.com/releases/latest").then(async (answer) => {
  if (!answer.ok) return;
  const release = await answer.json();
  const size = (name) => {
    const file = release.assets.find((asset) => asset.name === name);
    return file && Math.round(file.size / 1e6) + " MB";
  };
  const windows = size("1320R-Windows.zip"), android = size("1320R-Android.apk");
  if (windows) document.getElementById("win-size").textContent = "Zip file with 1320R.exe, " + windows;
  if (android) document.getElementById("apk-size").textContent = "APK file, " + android;
  const day = new Date(release.published_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  document.getElementById("build").textContent = "This is test build " + release.tag_name.replace("build-", "") + " from " + day + ", and a new one goes up often.";
}).catch(() => {});
