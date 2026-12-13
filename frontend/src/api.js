const API=import.meta.env.VITE_API_URL||'http://localhost:4000/api';
export async function api(path,{token,...options}={}) {
 const response=await fetch(`${API}${path}`,{...options,headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{}) ,...options.headers}});
 const data=response.status===204?null:await response.json();
 if(!response.ok)throw new Error(data?.error||'Request failed');
 return data;
}
