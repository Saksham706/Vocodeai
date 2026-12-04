const path = require("path");
const { rcedit } = require("rcedit");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.join(__dirname, "..", "public", "icon.ico");

  await rcedit(exePath, {
    icon: iconPath,
    "version-string": {
      ProductName: "VocodeAI",
      FileDescription: "VocodeAI — AI Cloud IDE",
      CompanyName: "VocodeAI",
      InternalName: "VocodeAI",
      OriginalFilename: exeName,
    },
  });
};
