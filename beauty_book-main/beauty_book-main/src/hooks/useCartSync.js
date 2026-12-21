import {useState} from 'react';
import {supabase} from '@/api/supabaseClient';
import {apiClient} from '@/lib/apiClient';
import {toast} from '@/components/ui/use-toast';
const SHOPIFY_VARIANT_RE=/^gid:\/\/shopify\/ProductVariant\/\d+$/;
const SHOPIFY_PRODUCT_RE=/^gid:\/\/shopify\/Product\/\d+$/;
const isBeautyBookProduct=id=>/^[a-f0-9-]{36}$/i.test(String(id||''));
const selectedVariant=product=>product?.selectedVariant||product?.variants?.find(v=>v.availableForSale)||product?.variants?.[0]||null;
export function useCartSync(){
 const [adding,setAdding]=useState(null),[error,setError]=useState(''),[cartCount,setCartCount]=useState(()=>Number(localStorage.getItem('bb_cart_count')||0));
 async function addToCart(product){
  if(adding||!product?.id)return false;setAdding(product.id);setError('');
  try{
   const {data:{session}}=await supabase.auth.getSession();let rows;
   const variant=selectedVariant(product);
   const variantId=product.variant_id||product.variantId||variant?.id||(SHOPIFY_VARIANT_RE.test(String(product.id))?product.id:'');
   const native=isBeautyBookProduct(product.id);
   if(session&&native)rows=(await apiClient.post('/cart',{action:'add',item:{produit_id:product.id,quantity:1}})).panier.items;
   else{
    if(!native&&!SHOPIFY_VARIANT_RE.test(String(variantId)))throw new Error('Sélectionnez une variante disponible avant de l’ajouter au panier.');
    rows=JSON.parse(localStorage.getItem('bb_local_cart')||'[]');
    const cartId=native?product.id:variantId;
    const existing=rows.find(i=>i.produit_id===cartId||(!native&&i.variant_id===variantId));
    if(existing)existing.quantity+=1;else rows.push({
      produit_id:cartId,
      variant_id:native?null:variantId,
      shopify:!native,
      shopify_product_id:!native?(product.shopify_product_id||(SHOPIFY_PRODUCT_RE.test(String(product.id))?product.id:null)):null,
      name:product.name||product.title,
      price:variant?.price??product.price,
      image_url:variant?.image?.url||product.img||product.image_url||'',
      brand:product.brand||product.vendor||'',
      variant:product.variant||variant?.title||'',
      selectedOptions:product.selectedOptions||variant?.options||{},
      quantity:1,
    });
    localStorage.setItem('bb_local_cart',JSON.stringify(rows));
   }
   setCartCount(rows.length);localStorage.setItem('bb_cart_count',String(rows.length));window.dispatchEvent(new Event('bb-cart-updated'));return true;
  }catch(e){setError(e.message);toast({variant:'destructive',title:'Ajout au panier impossible',description:e.message});return false;}finally{setAdding(null);}
 }
 return {addToCart,adding,cartCount,error};
}
