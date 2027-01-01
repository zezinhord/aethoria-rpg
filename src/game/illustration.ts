const DB_NAME="aethoria-illustrations";
const STORE_NAME="images";
function openIllustrationDB():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const request=indexedDB.open(DB_NAME,1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE_NAME))db.createObjectStore(STORE_NAME,{keyPath:"id"});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error("Não foi possível abrir o armazenamento de ilustrações."));});}
export async function saveSceneIllustration(dataUrl:string):Promise<string>{const db=await openIllustrationDB();const id=crypto.randomUUID();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE_NAME,"readwrite");tx.objectStore(STORE_NAME).put({id,dataUrl,createdAt:Date.now()});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error("Falha ao salvar a ilustração no aparelho."));});db.close();return id;}
export async function loadSceneIllustration(id:string):Promise<string|null>{const db=await openIllustrationDB();const value=await new Promise<string|null>((resolve,reject)=>{const request=db.transaction(STORE_NAME,"readonly").objectStore(STORE_NAME).get(id);request.onsuccess=()=>resolve(request.result?.dataUrl??null);request.onerror=()=>reject(new Error("Falha ao carregar a ilustração."));});db.close();return value;}
export async function createSceneIllustration(apiKey:string,narration:string):Promise<string>{
 if(!apiKey.trim())throw new Error("Conecte uma chave OpenAI para gerar imagens.");
 const prompt="Create a richly detailed, cinematic high-fantasy dark medieval concept-art illustration for the original world of Aethoria. Depict the following scene faithfully, without adding text, captions, UI, borders or watermarks. Maintain grounded medieval material culture, believable architecture, dramatic natural lighting and atmospheric depth. Scene description: "+narration.slice(0,3500);
 const response=await fetch("https://api.openai.com/v1/images/generations",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+apiKey.trim()},body:JSON.stringify({model:"gpt-image-1",prompt,size:"1024x1024",quality:"low"})});
 if(!response.ok){const raw=await response.text().catch(()=>"");let detail=raw;try{const parsed=JSON.parse(raw);detail=parsed.error?.message??parsed.message??raw;}catch{}throw new Error("A geração de imagem falhou: "+(detail.slice(0,260)||"verifique acesso e cobrança da API OpenAI."));}
 const data=await response.json() as {data?:{b64_json?:string}[]};
 const base64=data.data?.[0]?.b64_json;if(!base64)throw new Error("A API não retornou os dados da imagem.");
 return saveSceneIllustration("data:image/png;base64,"+base64);
}
