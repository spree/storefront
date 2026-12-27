import Script from "next/script";

// Klaviyo's loader: queues calls made before klaviyo.js arrives.
const KLAVIYO_STUB =
  '!function(){if(!window.klaviyo){window._klOnsite=window._klOnsite||[];try{window.klaviyo=new Proxy({},{get:function(n,i){return"push"===i?function(){var n;(n=window._klOnsite).push.apply(n,arguments)}:function(){for(var n=arguments.length,o=new Array(n),w=0;w<n;w++)o[w]=arguments[w];var t="function"==typeof o[o.length-1]?o.pop():void 0,e=new Promise((function(n){window._klOnsite.push([i].concat(o,[function(i){t&&t(i),n(i)}]))}));return e}}})}catch(n){window.klaviyo=window.klaviyo||[],window.klaviyo.push=function(){var n;(n=window._klOnsite).push.apply(n,arguments)}}}}();';

/** Klaviyo's onsite script, when KLAVIYO_COMPANY_ID (the public key) is set. */
export function KlaviyoScript() {
  const companyId = process.env.KLAVIYO_COMPANY_ID?.trim();
  if (!companyId) return null;
  const id = encodeURIComponent(companyId);

  return (
    <>
      <Script id="klaviyo-init" strategy="afterInteractive">
        {KLAVIYO_STUB}
      </Script>
      <Script
        id="klaviyo-onsite"
        strategy="afterInteractive"
        src={`https://static.klaviyo.com/onsite/js/${id}/klaviyo.js?company_id=${id}`}
      />
    </>
  );
}
