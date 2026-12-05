export type PortalField = { name: string; key: string; required: boolean }
export type PortalService = { id: string; title: string; sheet?: string }
export type PortalRequest = { requestCode: string; status: string; createdAt?: string }
async function call<T = any>(payload: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/portal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data?.ok === false) throw new Error(data?.error || 'PORTAL_REQUEST_FAILED')
  return data as T
}
export const portalApi = {
  services: () => call<{ok:boolean;services:PortalService[]}>({action:'listServices'}),
  schema: (service:string) => call<{ok:boolean;fields:PortalField[];title:string}>({action:'getFormSchema',service}),
  submit: (service:string,fields:Record<string,string>) => call<{ok:boolean;requestCode:string;status:string}>({action:'submitRequest',service,fields}),
  lookup: (service:string,requestCode:string,phone:string) => call<{ok:boolean;request:PortalRequest|null}>({action:'lookupRequest',service,requestCode,phone}),
  login: (username:string,password:string) => call<{ok:boolean;adminToken:string}>({action:'adminLogin',username,password}),
  requests: (adminToken:string,service:string) => call<{ok:boolean;rows:any[]}>({action:'listRequests',adminToken,service}),
  updateStatus: (adminToken:string,service:string,requestCode:string,status:string) => call<{ok:boolean}>({action:'updateRequestStatus',adminToken,service,requestCode,status}),
  inspectSheet: (adminToken:string,spreadsheetUrl:string) => call<{ok:boolean;spreadsheetTitle:string;sheets:Array<{name:string;headers:string[]}>}>({action:'inspectSheet',adminToken,spreadsheetUrl}),
  addService: (adminToken:string,service:string,title:string,spreadsheetUrl:string,sheet:string) => call<{ok:boolean;service:PortalService}>({action:'addService',adminToken,service,title,spreadsheetUrl,sheet}),
  createCitizen: (adminToken:string,data:{phone:string;fullName:string;motherName?:string;address?:string;occupation?:string;education?:string;code:string;notes?:string}) => call<{ok:boolean;citizen:{phone:string;fullName:string;status:string}}>({action:'createCitizen',adminToken,...data}),
  citizens: (adminToken:string) => call<{ok:boolean;citizens:Array<{phone:string;fullName:string;motherName:string;address:string;occupation:string;education:string;notes:string;status:string}>}>({action:'listCitizens',adminToken}),
  updateCitizen: (adminToken:string,phone:string,data:{password?:string;status?:string}) => call<{ok:boolean}>({action:'updateCitizen',adminToken,phone,...data}),
  citizenLogin: (phone:string,code:string) => call<{ok:boolean;citizenToken:string;citizen:{phone:string;fullName:string;motherName:string;address:string;occupation:string;education:string;notes:string}}>({action:'citizenLogin',phone,code}),
  citizenRequests: (citizenToken:string) => call<{ok:boolean;requests:Array<{requestCode:string;service:string;status:string;createdAt:string}>}>({action:'citizenRequests',citizenToken}),
}
