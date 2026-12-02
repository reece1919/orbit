const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
test('Conservatory attention is in Today once, before Almanac',()=>{
 const html=read('index.html');
 const start=html.indexOf('class="module today-main"'),attention=html.indexOf('id="gaia-home-attention"'),almanac=html.indexOf('id="sanctum-almanac"'),week=html.indexOf('id="grimoire-home-calendar"');
 assert.ok(start<attention&&attention<almanac&&almanac<week);
 for(const id of ['gaia-home-attention','gaia-home-note','gaia-home-flags','gaia-home-review-status','gaia-home-recommendations','home-week-source-note'])assert.equal(html.split('id="'+id+'"').length,2);
});
test('Home source notices distinguish unavailable data from empty data',()=>{
 const cal=read('calendar.js'),google=read('google-calendar.js'),todo=read('integrations.js');
 assert.ok(google.includes('lastSync,loaded,rangeStart,rangeEnd'));
 assert.ok(cal.includes('google.rangeEnd<=days[days.length-1]'));
 assert.ok(cal.includes('todoist.partial'));
 assert.ok(cal.includes('sourceNote.textContent=sourceNotes.join'));
 assert.ok(cal.includes('No other items loaded yet. See connection status above.'));
 assert.ok(todo.includes('partial:todoistPartial'));
 assert.ok(todo.includes('Task data unavailable. Refresh Todoist to retry.'));
});
