const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');

function calendarHarness(){
  const nodes=new Map();
  const node=()=>({dataset:{},innerHTML:'',textContent:'',querySelector:()=>node(),querySelectorAll:()=>[],addEventListener(){},setAttribute(){},classList:{toggle(){}}});
  const document={querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll:()=>[],addEventListener(){},dispatchEvent(){}};
  const state={google:'ready',todoist:{connected:true,loading:false,syncedAt:'now'},owner:'owner'};
  const window={ORBITLocal:{getOwner:()=>state.owner,snapshot:()=>({calendarEvents:[]})},ORBITConnectedTodoist:{getCalendarStatus:()=>state.todoist,getCalendarTasks:()=>[],active:()=>true},ORBITGoogleCalendar:{getRangeStatus:()=>state.google,getStatus:()=>({connected:true}),getTodayEvents:()=>[],getEvents:()=>[],ensureRange(){}}};
  vm.runInNewContext(read('calendar.js'),{document,window,CustomEvent:class{}});
  return {state,window,nodes};
}
test('calendar empty state requires complete source data',()=>{
  const {state,window,nodes}=calendarHarness();
  const day=nodes.get('#calendar-day-list');
  assert.match(day.innerHTML,/Nothing scheduled/);
  state.google='unloaded';window.ORBITCalendar.render();
  assert.doesNotMatch(day.innerHTML,/Nothing scheduled/);
  assert.match(day.innerHTML,/Google Calendar data is unavailable or incomplete/);
  state.google='ready';state.todoist.partial=true;window.ORBITCalendar.render();
  assert.doesNotMatch(day.innerHTML,/Nothing scheduled/);
  assert.match(day.innerHTML,/Todoist data is unavailable or incomplete/);
  state.todoist.partial=false;window.ORBITCalendar.render();
  assert.match(day.innerHTML,/Nothing scheduled/);
  state.owner='';window.ORBITCalendar.render();
  assert.match(day.innerHTML,/Sign in/);
});
test('week preview discloses incomplete calendar sources',()=>{
  const {state,window,nodes}=calendarHarness();
  state.google='loading';state.todoist.connected=false;window.ORBITCalendar.render();
  const preview=nodes.get('#home-week-summary').innerHTML;
  const selection=window.ORBITCalendar.getSelection();
  if(selection.days.some(d=>d>selection.today)){
    assert.match(preview,/Google Calendar is loading/);
    assert.match(preview,/Todoist is not connected/);
    assert.doesNotMatch(preview,/No other dated items/);
  }
});
test('range coverage and distant refresh preserve existing Today cache',()=>{
  const js=read('google-calendar.js');
  assert.match(js,/loaded&&rangeStart<=start&&rangeEnd>=end\?'ready':'unloaded'/);
  assert.match(js,/if\(busy\)return 'loading'/);
  const refresh=js.split('function refresh(){')[1].split("$('#cal-google-refresh')")[0];
  assert.match(refresh,/if\(!needsRange\|\|\(needsRange\[0\]<=now&&now<needsRange\[1\]\)\)\{todayCache=null;todayCacheKey='';\}/);
  assert.match(read('integrations.js'),/getCalendarStatus:.*partial:todoistPartial/);
});
