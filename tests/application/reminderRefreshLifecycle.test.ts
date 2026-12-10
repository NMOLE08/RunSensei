import { refreshActivePlanReminders, setRemindersEnabled, saveReminderSettings } from '@/application/reminderRefresh';
let mockOwner='a',mockSettings=new Map<string,string>(),mockRecords:any[]=[],mockGate:Promise<void>|null=null,mockEntered:(()=>void)|null=null;
const mockNative={setOwner:jest.fn(async()=>undefined),setAlarmStyle:jest.fn(async()=>undefined),cancelOwner:jest.fn(async()=>undefined)};
const mockAPI={requestPermissionsAsync:jest.fn(async()=>({granted:true})),schedule:jest.fn(async()=>`torto-reminder:${mockAPI.schedule.mock.calls.length}`),cancel:jest.fn(async()=>undefined)};
const mockSession={id:'assignment',logicalSessionId:'logical',revisionId:'rev',plannedDate:'2026-12-08',phase:'base',role:'easy',prescriptionJson:'{}'};
const mockRepo={isOwnedBy:(o:string)=>o==='a',listReminders:async()=>mockRecords.map(x=>({...x})),getActiveExecution:async()=>({snapshot:{plan:{recommendationState:'active'},assignments:[mockSession]},resolutions:[]}),getReviewInputs:async()=>{mockEntered?.();if(mockGate)await mockGate;return{profile:{trainingTimezone:'UTC'},resolutions:[]};},getAppSetting:async(k:string)=>mockSettings.get(k)??null,setAppSetting:async(k:string,v:string)=>{mockSettings.set(k,v);},replaceReminders:async(r:any[])=>{mockRecords=r;}};
jest.mock('@/application/localAccount',()=>({requireActiveAccountId:async()=>mockOwner,getAuthenticatedAccountId:async()=>mockOwner}));
jest.mock('@/data/expoSqliteDatabase',()=>({openAppDatabase:async()=>({})}));
jest.mock('@/data/migrations',()=>({migrate:async()=>undefined}));
jest.mock('@/data/repositories',()=>({TrainingRepository:class{constructor(){return mockRepo;}}}));
jest.mock('@/data/fitnessAssessmentRepository',()=>({FitnessAssessmentRepository:class{async loadDraft(){return{coachId:'moss'};}}}));
jest.mock('@/services/reminders/nativeBridge',()=>({nativeReminders:()=>mockNative}));
jest.mock('@/services/reminders/expoNotifications',()=>({createReminderNotifications:()=>mockAPI,expoLocalNotifications:{cancel:(id:string)=>mockAPI.cancel(id)}}));
beforeEach(()=>{mockOwner='a';mockSettings=new Map([['reminders_enabled:a','true']]);mockRecords=[];mockGate=null;mockEntered=null;jest.clearAllMocks();jest.spyOn(Date,'now').mockReturnValue(Date.parse('2026-12-07T00:00:00Z'));});
afterEach(()=>jest.restoreAllMocks());
function hold(){let resume!:()=>void,entered!:()=>void;mockGate=new Promise<void>(r=>{resume=r;});const started=new Promise<void>(r=>{entered=r;});mockEntered=entered;return{resume,started};}
test('toggle-off waits for an older refresh then cancels its schedules, leaving OFF final',async()=>{
 const gate=hold(),r=refreshActivePlanReminders();await gate.started;const off=setRemindersEnabled(false);gate.resume();await Promise.all([r,off]);
 expect(mockSettings.get('reminders_enabled:a')).toBe('false');expect(mockRecords.every(r=>r.currentState==='cancelled')).toBe(true);expect(mockAPI.schedule).toHaveBeenCalledTimes(1);expect(mockAPI.cancel).toHaveBeenCalled();
});
test('a stale account refresh cannot change native ownership or schedule after switching accounts',async()=>{
 const gate=hold(),r=refreshActivePlanReminders();await gate.started;mockOwner='b';gate.resume();await expect(r).rejects.toThrow('account changed');
 expect(mockNative.setOwner).not.toHaveBeenCalled();expect(mockAPI.schedule).not.toHaveBeenCalled();expect(mockNative.setAlarmStyle).not.toHaveBeenCalled();
});
test('saving a new time serializes after refresh and leaves only the new-time reservation',async()=>{
 const gate=hold(),r=refreshActivePlanReminders();await gate.started;const changed=saveReminderSettings({localTime:'06:30'});gate.resume();await Promise.all([r,changed]);
 expect(mockRecords).toHaveLength(1);expect(mockRecords[0].localTime).toBe('06:30');expect(mockAPI.schedule).toHaveBeenCalledTimes(2);expect(mockAPI.cancel).toHaveBeenCalledTimes(1);
});
