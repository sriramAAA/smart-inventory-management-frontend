import axios from 'axios';
const api=axios.create({baseURL:import.meta.env.VITE_API_BASE_URL||'http://localhost:8080/api',headers:{'Content-Type':'application/json'}});
export const products={all:(search='')=>api.get('/products',{params:search?{search}:{}}),get:id=>api.get(`/products/${id}`),create:d=>api.post('/products',d),update:(id,d)=>api.put(`/products/${id}`,d),remove:id=>api.delete(`/products/${id}`),low:()=>api.get('/products/low-stock')};
export const categories={all:()=>api.get('/categories'),create:d=>api.post('/categories',d),update:(id,d)=>api.put(`/categories/${id}`,d),remove:id=>api.delete(`/categories/${id}`)};
export const suppliers={all:()=>api.get('/suppliers'),create:d=>api.post('/suppliers',d),update:(id,d)=>api.put(`/suppliers/${id}`,d),remove:id=>api.delete(`/suppliers/${id}`)};
export const stock={in:d=>api.post('/stock/in',d),out:d=>api.post('/stock/out',d),history:()=>api.get('/stock/transactions')};
export const dashboard=()=>api.get('/dashboard/summary');
export const errorText=e=>{
  const data=e?.response?.data;
  if(typeof data==='string')return data;
  if(data?.message)return data.message;
  if(data?.error)return data.error;
  const details=Object.values(data||{}).flatMap(value=>{
    if(typeof value==='string')return[value];
    if(Array.isArray(value))return value.filter(item=>typeof item==='string');
    if(value&&typeof value==='object')return Object.values(value).filter(item=>typeof item==='string');
    return[];
  });
  return details.join(', ')||e?.message||'Request failed';
};
