"use strict";
exports.pdf = require("./vendor/pdf-lib.min");
exports.geu = () =>
  require("node:fs").readFileSync(
    require("node:path").join(__dirname, "GEU-Briefpapier.pdf"),
  );
