const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../frontend');
assert.ok(!fs.readFileSync(path.join(root,'js/layout.js'),'utf8').includes('wvSiteBanner'));
assert.ok(!fs.readFileSync(path.join(root,'privacy.html'),'utf8').includes('wv_adsterra'));
for (const [file, expected] of [['home-banner',204],['banner-policy',410]]) {
  let status;
  require('../frontend/api/'+file+'.js')({}, {setHeader(){},status(n){status=n;return this;},end(){}});
  assert.equal(status,expected);
}
