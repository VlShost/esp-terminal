// User-supplied initial configuration, preserving exact parameter IDs and order.
// Device-specific identifiers and destination port are never persisted in a template.
export const DEFAULT_TEMPLATE = [
 'debug 1',
 'setparam -198 $PMTK353,1,0,0,0,0',
 'setparam 0242 internet',
 'setparam -36 9600',
 'setparam -30 25',
 'setparam 903 30',
 'setparam 11 600',
 'setparam 12 200',
 'setparam 270 30',
 'setparam 1232 0',
 'setparam 1903 30',
 'setparam 1011 600',
 'setparam 1012 200',
 'setparam 1013 10',
 'setparam 1270 30',
].join('\n');
export type ProvisioningInput={imei:string;sn:string;port:string;template:string};
export type ProvisioningStep={title:string;command:string;note:string};
export function validateTemplate(value:string):string {
 const lines=value.split(/\r\n|\r|\n/).map(v=>v.trim()).filter(v=>v&&!v.startsWith('//'));
 if(!lines.length||lines.length>100||value.length>16000)throw new Error('Template must contain 1–100 commands.');
 const seen=new Set<string>();
 for(const line of lines){
   if(line==='debug 1'||line==='debug 0')continue;
   const m=line.match(/^setparam (-?\d{1,8}) ([^;\x00-\x1f\x7f]+)$/);
   if(!m||!m[2].trim())throw new Error('Only debug 0/1 and setparam ID VALUE are allowed in a template: '+line);
   const id=Number(m[1]);
   if(id===-31||id===246)throw new Error('Serial number and server port belong in the device fields, not the template.');
   if(seen.has(String(id)))throw new Error('Duplicate parameter: '+m[1]);
   seen.add(String(id));
 }
 return lines.join('\n');
}
export function provisioningPlan(input:ProvisioningInput):ProvisioningStep[]{
 const {imei,sn,port}=input;
 if(!/^\d{15}$/.test(imei)||/^0{15}$/.test(imei))throw new Error('Enter the original 15-digit IMEI assigned to the installed module.');
 if(!/^\d{1,10}$/.test(sn)||Number(sn)===0)throw new Error('Enter the tracker serial number.');
 if(port&&(!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535))throw new Error('Server port must be 1–65535, or blank to leave unchanged.');
 const template=validateTemplate(input.template);
 return [
  {title:'Module IMEI',command:'at+egmr=1,7,"'+imei+'"',note:'Use only the IMEI legitimately assigned to this physical module. Check its response before proceeding.'},
  {title:'Base configuration',command:template,note:'Sends the saved parameter block in its original order. Check the terminal response.'},
  {title:'Serial number / server port',command:'setparam -31 '+sn+(port?'\nsetparam 0246 '+port:''),note:port?'Check SN and client destination before sending.':'Server port is not changed; configure it separately later.'},
  {title:'Erase journal',command:'deleterecords',note:'Permanently deletes stored records. Only perform this on the intended tracker.'},
  {title:'Restart',command:'cpureset',note:'Wait for the device to finish restarting before verifying.'},
  {title:'Read back',command:'getver\ngetparam -31'+(port?'\ngetparam 0246':'')+'\n'+template.split('\n').filter(line=>line.startsWith('setparam ')).map(line=>'getparam '+line.split(' ')[1]).join('\n'),note:'Compare the returned identity and parameter values with the intended configuration. Unsupported reads remain unverified.'},
 ];
}
