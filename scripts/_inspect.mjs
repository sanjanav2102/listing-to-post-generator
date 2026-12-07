import * as cheerio from "cheerio";
import fs from "fs";
import path from "path";
const html = fs.readFileSync(path.join(process.env.TEMP, "gf-1418.html"), "utf8");
const $ = cheerio.load(html);
const h = $("#amenities");
let node = h.get(0);
for (let i = 0; i < 6 && node; i++) {
  const el = $(node);
  console.log(i, node.tagName, el.attr("class"), "items", el.find(".amenity-item").length, "children", el.children().length);
  node = node.parent || null;
}
