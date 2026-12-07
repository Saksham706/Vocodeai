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
      ProductName: "Vocodeai",
      FileDescription: "Vocodeai — AI Cloud IDE",
      CompanyName: "Vocodeai",
      InternalName: "Vocodeai",
      OriginalFilename: exeName,
    },
  });
};
