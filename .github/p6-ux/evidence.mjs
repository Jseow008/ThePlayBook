export default class Reporter {
  onTestEnd(test, result) {
    const att=result.attachments.find(a=>a.name==='reader-note-save');
    if(att?.body){
      const d=JSON.parse(att.body.toString());
      console.log('SAVE RESULT',test.parent.project().name,result.status,d.observedMs,d.attempts[0]?.status,d.attempts[0]?.headersMs,d.persisted?.matches);
    }
  }
}