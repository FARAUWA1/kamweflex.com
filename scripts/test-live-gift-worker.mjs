import { generateKeyPairSync } from "node:crypto";
import worker from "../src/worker/index.ts";

const project = "kamweflex-bf4ae";
const database = "ai-studio-kamweflex-3a1b0c5d-6a53-4e4c-9e4b-8a971949c167";
const docs = new Map();
let revision = 0;
const enc = (v) => v === null ? { nullValue: null } : typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k,x]) => [k,enc(x)])) } };
const dec = (v) => !v ? undefined : "stringValue" in v ? v.stringValue : "doubleValue" in v ? Number(v.doubleValue) : "integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : "timestampValue" in v ? v.timestampValue : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k,x]) => [k,dec(x)])) : "arrayValue" in v ? (v.arrayValue.values || []).map(dec) : undefined;
const encoded = (o) => Object.fromEntries(Object.entries(o).map(([k,v]) => [k,enc(v)]));
function put(path, data) { docs.set(path,{name:`projects/${project}/databases/${database}/documents/${path}`,fields:encoded(data),updateTime:`rev-${++revision}`}); }
const resp = (data,status=200) => new Response(JSON.stringify(data),{status});
const err = (status,message) => resp({error:{message}},status);
function commit(writes) {
  const staged = new Map(docs);
  for (const w of writes) {
    const path=w.update.name.split("/documents/")[1], old=staged.get(path), pre=w.currentDocument||{};
    if (pre.exists===false && old) return err(409,"Document already exists");
    if (pre.updateTime && (!old || old.updateTime!==pre.updateTime)) return err(409,"Document update time mismatch");
    const next=old?{...old.fields}:{}, incoming=w.update.fields||{}, mask=w.updateMask?.fieldPaths||Object.keys(incoming);
    for (const k of mask) { if (k in incoming) next[k]=incoming[k]; else delete next[k]; }
    staged.set(path,{name:w.update.name,fields:next,updateTime:`rev-${++revision}`});
  }
  docs.clear(); for (const [k,v] of staged) docs.set(k,v);
  return resp({writeResults:writes.map(()=>({}))});
}
const {privateKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const env={FIREBASE_PROJECT_ID:project,FIREBASE_DATABASE_ID:database,FIREBASE_API_KEY:"test-key",APP_ORIGIN:"https://kamweflex-bf4ae.web.app",FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({type:"service_account",project_id:project,client_email:"test@kamweflex.iam.gserviceaccount.com",private_key:privateKey.export({type:"pkcs8",format:"pem"}).toString()})};
const identities=new Map([["sender-token","sender_uid"],["poor-token","poor_uid"],["blocked-token","blocked_uid"],["host-token","host_uid"],["race-token","race_uid"]]);
put("users/sender_uid",{status:"active",kmCoins:100,stageName:"Sender"});
put("users/poor_uid",{status:"active",kmCoins:2,stageName:"Poor"});
put("users/blocked_uid",{status:"active",kmCoins:100,stageName:"Blocked"});
put("users/host_uid",{status:"active",kmCoins:0,stageName:"Host"});
put("users/race_uid",{status:"active",kmCoins:100,stageName:"Racer"});
put("users/recipient_uid",{status:"active",kmCoins:0,stageName:"Recipient"});
put("users/unlisted_uid",{status:"active",kmCoins:0,stageName:"Unlisted"});
put("liveBroadcasts/room_test/guests/recipient_uid",{uid:"recipient_uid",status:"on_stage",displayName:"Recipient"});
put("liveBroadcasts/room_race/guests/recipient_uid",{uid:"recipient_uid",status:"on_stage",displayName:"Recipient"});
put("liveBroadcasts/room_blocked/guests/recipient_uid",{uid:"recipient_uid",status:"on_stage",displayName:"Recipient"});
put("giftCatalog/gift_heart",{name:"Heart",iconEmoji:"❤️",priceCoins:10,enabled:true});
put("giftCatalog/gift_rose",{name:"Rose",iconEmoji:"🌹",priceCoins:20,enabled:true});
put("liveBroadcasts/room_test",{status:"live",visibility:"public",artistId:"host_uid",blockedUserIds:[],totalGiftsCoins:0,giftsCount:0});
put("liveBroadcasts/room_blocked",{status:"live",visibility:"public",artistId:"host_uid",blockedUserIds:["blocked_uid"],totalGiftsCoins:0,giftsCount:0});
put("liveBroadcasts/room_race",{status:"live",visibility:"public",artistId:"host_uid",blockedUserIds:[],totalGiftsCoins:0,giftsCount:0});
put("liveBroadcasts/room_private",{status:"live",visibility:"private",artistId:"host_uid",blockedUserIds:[],totalGiftsCoins:0,giftsCount:0});
put("liveBroadcasts/room_private/invites/sender_uid",{id:"sender_uid",broadcastId:"room_private",hostUid:"host_uid",inviteeUid:"sender_uid",status:"accepted"});
put("liveBroadcasts/room_private_pending",{status:"live",visibility:"private",artistId:"host_uid",blockedUserIds:[],totalGiftsCoins:0,giftsCount:0});
put("liveBroadcasts/room_private_pending/invites/sender_uid",{id:"sender_uid",broadcastId:"room_private_pending",hostUid:"host_uid",inviteeUid:"sender_uid",status:"pending"});
const originalFetch=globalThis.fetch;
let raceSenderReads=0; let releaseRaceBarrier; const raceBarrier=new Promise(resolve=>{releaseRaceBarrier=resolve;});
globalThis.fetch=async(input,init={})=>{
  const u=new URL(typeof input==="string"?input:input.url);
  if(u.hostname==="identitytoolkit.googleapis.com"){const uid=identities.get(JSON.parse(init.body||"{}").idToken);return uid?resp({users:[{localId:uid,email:uid+"@test",emailVerified:true}]}):err(401,"Invalid token");}
  if(u.hostname==="oauth2.googleapis.com")return resp({access_token:"mock-google-token"});
  if(u.hostname==="firestore.googleapis.com"){
    if(u.pathname.endsWith("/documents:commit"))return commit(JSON.parse(init.body||"{}").writes||[]);
    const marker="/documents/",path=u.pathname.slice(u.pathname.indexOf(marker)+marker.length);
    if((init.method||"GET")==="GET" && path.includes("/")){
      if(path==="users/race_uid"){raceSenderReads++;if(raceSenderReads===2)releaseRaceBarrier();await raceBarrier;}
      const found=docs.get(path); if(found)return resp(found);
      if(path.endsWith("/earnings")){const prefix=path+"/";return resp({documents:[...docs.entries()].filter(([k])=>k.startsWith(prefix)&&!k.slice(prefix.length).includes("/")).map(([,v])=>v)});}
      return err(404,"Document not found");
    }
    if((init.method||"GET")==="GET"){const prefix=path+"/";return resp({documents:[...docs.entries()].filter(([k])=>k.startsWith(prefix)&&!k.slice(prefix.length).includes("/")).map(([,v])=>v)});}
  }
  return err(500,"Unexpected mocked request "+u);
};
const assert=(v,m)=>{if(!v)throw new Error(m);};
const get=(p,k)=>dec(docs.get(p)?.fields?.[k]);
async function call(path,token,body){const r=await worker.fetch(new Request("https://worker.test"+path,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body)}),env);return {status:r.status,body:await r.json()};}
try{
 const gift={broadcastId:"room_test",giftId:"gift_heart",recipientUid:"recipient_uid",requestId:"request_success_01"};
 const first=await call("/api/live/gifts/send","sender-token",gift);
 assert(first.status===200&&first.body.ok,"valid gift failed: "+JSON.stringify(first));
 assert(get("users/sender_uid","kmCoins")===90,"sender wallet was not debited exactly once");
 assert(get("transactions/tx_livegift_sender_uid_request_success_01","status")==="completed","gift ledger status mismatch");
 assert(get("liveBroadcasts/room_test/comments/gift_sender_uid_request_success_01","kind")==="gift","gift comment missing");
 assert(get("liveBroadcasts/room_test/earnings/recipient_uid","earnedCoins")===10,"escrow earning mismatch");
 const duplicate=await call("/api/live/gifts/send","sender-token",gift);
 assert(duplicate.status===200&&duplicate.body.alreadyProcessed&&get("users/sender_uid","kmCoins")===90,"duplicate request was not idempotent");
 const reused=await call("/api/live/gifts/send","sender-token",{...gift,giftId:"gift_rose"});
 assert(reused.status===409&&reused.body.code==="IDEMPOTENCY_KEY_REUSED"&&get("users/sender_uid","kmCoins")===90,"reused request ID with different gift must be rejected");
 const unlisted=await call("/api/live/gifts/send","sender-token",{...gift,recipientUid:"unlisted_uid",requestId:"request_unlisted_01"});
 assert(unlisted.status===403&&unlisted.body.code==="RECIPIENT_NOT_ON_STAGE"&&get("users/sender_uid","kmCoins")===90,"non-stage recipient must not receive targeted gifts");
 const privateAccepted=await call("/api/live/gifts/send","sender-token",{...gift,broadcastId:"room_private",recipientUid:"host_uid",requestId:"request_private_01"});
 assert(privateAccepted.status===200&&privateAccepted.body.ok,"accepted private-room invite must permit gifting");
 const privatePending=await call("/api/live/gifts/send","sender-token",{...gift,broadcastId:"room_private_pending",recipientUid:"host_uid",requestId:"request_private_02"});
 assert(privatePending.status===403&&privatePending.body.code==="PRIVATE_ROOM_INVITE_REQUIRED","pending private-room invite must not permit gifting");
 const poor=await call("/api/live/gifts/send","poor-token",{...gift,requestId:"request_poor_001"});
 assert(poor.status===409&&poor.body.code==="INSUFFICIENT_COINS"&&get("users/poor_uid","kmCoins")===2,"insufficient balance was not safely rejected");
 const blocked=await call("/api/live/gifts/send","blocked-token",{...gift,broadcastId:"room_blocked",requestId:"request_blocked_01"});
 assert(blocked.status===403&&blocked.body.code==="VIEWER_BLOCKED"&&get("users/blocked_uid","kmCoins")===100,"blocked viewer gift was not rejected");
 const a={broadcastId:"room_race",giftId:"gift_heart",recipientUid:"recipient_uid",requestId:"race_request_A1"};
 const b={...a,requestId:"race_request_B1"};
 const race=await Promise.all([call("/api/live/gifts/send","race-token",a),call("/api/live/gifts/send","race-token",b)]);
 assert(race.filter(x=>x.status===200&&x.body.ok).length===1,"concurrent stale-wallet writes were not serialized: "+JSON.stringify(race));
 assert(get("users/race_uid","kmCoins")===90&&get("liveBroadcasts/room_race","giftsCount")===1,"concurrent gift caused duplicate debit or counter");
 const room=docs.get("liveBroadcasts/room_test");room.fields.status=enc("ended");room.updateTime=`rev-${++revision}`;
 const settled=await call("/api/live/settle-session-earnings","host-token",{broadcastId:"room_test"});
 assert(settled.status===200&&settled.body.settled===1,"host settlement failed: "+JSON.stringify(settled));
 assert(get("users/recipient_uid","kmCoins")===10&&get("users/recipient_uid","totalGiftCoinsReceived")===10&&get("liveBroadcasts/room_test/earnings/recipient_uid","settled")===true,"settlement failed to credit and close escrow");
 const again=await call("/api/live/settle-session-earnings","host-token",{broadcastId:"room_test"});
 assert(again.status===200&&again.body.alreadySettled===1&&get("users/recipient_uid","kmCoins")===10,"repeat settlement credited twice");
 console.log("Authenticated live gifting integration tests passed: atomic debit, transaction, comment, escrow, duplicate request, insufficient balance, blocked viewer, concurrent wallet race, settlement, and repeat settlement.");
}finally{globalThis.fetch=originalFetch;}
