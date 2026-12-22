(function(){
  var calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  var fine=matchMedia('(pointer:fine)').matches&&!calm;

  /* scroll progress bar */
  var bar=document.getElementById('progress');
  function prog(){
    var h=document.documentElement,max=h.scrollHeight-h.clientHeight;
    bar.style.transform='scaleX('+(max>0?Math.min(h.scrollTop/max,1):0)+')';
  }
  addEventListener('scroll',prog,{passive:true});prog();

  /* hero glow follows the pointer, code card tilts */
  if(fine){
    var hero=document.querySelector('.hero'),tilt=document.querySelector('.tilt'),card=document.getElementById('herocard');
    hero.addEventListener('pointermove',function(e){
      var r=hero.getBoundingClientRect();
      hero.style.setProperty('--mx',(e.clientX-r.left)+'px');
      hero.style.setProperty('--my',(e.clientY-r.top)+'px');
    });
    tilt.addEventListener('pointermove',function(e){
      var r=tilt.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
      card.style.transform='rotateY('+(x*9).toFixed(2)+'deg) rotateX('+(-y*9).toFixed(2)+'deg)';
    });
    tilt.addEventListener('pointerleave',function(){card.style.transform=''});
  }

  /* count-up numbers (final value is already in the HTML) */
  if(!calm&&'IntersectionObserver' in window){
    var io=new IntersectionObserver(function(list){
      list.forEach(function(en){
        if(!en.isIntersecting)return;
        io.unobserve(en.target);
        var el=en.target,end=+el.dataset.count,suf=el.dataset.suffix||'',t0=null;
        function step(t){
          if(t0===null)t0=t;
          var p=Math.min((t-t0)/1000,1),v=Math.round(end*(1-Math.pow(1-p,3)));
          el.textContent=v+suf;
          if(p<1)requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    },{threshold:.6});
    document.querySelectorAll('[data-count]').forEach(function(el){io.observe(el)});
  }

  /* API lab: tabs, highlighted code, sample request */
  var T=[
    {file:'orders-route.php',m:'GET',p:'/wp-json/app/v1/orders/1042',st:'200 OK',
     body:'{\n  "id": 1042,\n  "status": "processing",\n  "total": "2499.00"\n}',
     code:String.raw`add_action( 'rest_api_init', function () {
    register_rest_route( 'app/v1', '/orders/(?P<id>\d+)', [
        'methods'             => 'GET',
        'callback'            => 'app_get_order',
        'permission_callback' => function () {
            return current_user_can( 'edit_shop_orders' );
        },
    ] );
} );

function app_get_order( WP_REST_Request $req ) {
    $order = wc_get_order( absint( $req['id'] ) );

    if ( ! $order ) {
        return new WP_Error( 'not_found', 'Order not found', [ 'status' => 404 ] );
    }

    return rest_ensure_response( [
        'id'     => $order->get_id(),
        'status' => $order->get_status(),
        'total'  => $order->get_total(),
    ] );
}`},
    {file:'razorpay-webhook.php',m:'POST',p:'/wp-json/app/v1/razorpay-webhook',st:'200 OK',
     body:'{\n  "ok": true\n}',
     code:String.raw`function app_razorpay_webhook( WP_REST_Request $req ) {
    $body = $req->get_body();
    $sent = (string) $req->get_header( 'x-razorpay-signature' );
    $calc = hash_hmac( 'sha256', $body, RAZORPAY_WEBHOOK_SECRET );

    // reject anything that Razorpay did not sign
    if ( ! hash_equals( $calc, $sent ) ) {
        return new WP_Error( 'bad_signature', 'Invalid signature', [ 'status' => 401 ] );
    }

    $event = json_decode( $body, true );

    if ( 'payment.captured' === $event['event'] ) {
        // mark the order paid, then sync the customer to the CRM
    }

    return new WP_REST_Response( [ 'ok' => true ], 200 );
}`},
    {file:'crm-sync.php',m:'POST',p:'https://crm.example.com/api/contacts',st:'200 OK',
     body:'{\n  "synced": true\n}',
     code:String.raw`$response = wp_remote_post( $crm_url, [
    'timeout' => 15,
    'headers' => [
        'Authorization' => 'Bearer ' . $token,
        'Content-Type'  => 'application/json',
    ],
    'body'    => wp_json_encode( $payload ),
] );

$code = wp_remote_retrieve_response_code( $response );

if ( is_wp_error( $response ) || 200 !== $code ) {
    error_log( 'CRM sync failed for order ' . $order_id );
    // queue the record to retry later
}`}
  ];
  var snip=document.getElementById('snip'),bodyEl=document.getElementById('body'),sendBtn=document.getElementById('send'),
      tabs=document.querySelectorAll('.tabs button'),cur=0;
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
  function hl(src){
    return esc(src).replace(/(\/\/[^\n]*)|('(?:[^'\\\n]|\\.)*')|\b(function|return|if|new|true|false|null)\b|\b([A-Za-z_][A-Za-z0-9_]*)(?=\()/g,function(m,c,s,k,f){
      if(c)return '<span class="c">'+c+'</span>';
      if(s)return '<span class="s">'+s+'</span>';
      if(k)return '<span class="k">'+k+'</span>';
      if(f)return '<span class="f">'+f+'</span>';
      return m;
    });
  }
  function showBody(t){
    bodyEl.innerHTML=t.body.split('\n').map(function(l,i){return '<span class="ln" style="--i:'+i+'">'+esc(l)+'</span>'}).join('');
  }
  function pick(i){
    cur=i;var t=T[i];
    tabs.forEach(function(b,j){b.setAttribute('aria-selected',j===i?'true':'false')});
    snip.setAttribute('aria-labelledby','tab'+i);
    snip.innerHTML=t.code.split('\n').map(function(l){return '<span class="ln">'+(hl(l)||' ')+'</span>'}).join('');
    snip.scrollTop=0;
    document.getElementById('fname').textContent=t.file;
    document.getElementById('meth').textContent=t.m;
    document.getElementById('path').textContent=t.p;
    document.getElementById('pill').textContent=t.st;
    showBody(t);
  }
  tabs.forEach(function(b){b.addEventListener('click',function(){pick(+b.dataset.i)})});
  sendBtn.addEventListener('click',function(){
    sendBtn.disabled=true;sendBtn.textContent='Sending…';
    document.getElementById('pill').textContent='…';bodyEl.innerHTML='';
    setTimeout(function(){
      document.getElementById('pill').textContent=T[cur].st;
      showBody(T[cur]);
      sendBtn.disabled=false;sendBtn.textContent='Send request';
    },calm?0:550);
  });
  pick(0);

  /* copy email */
  var btn=document.getElementById('copy'),email='snehabhut19@gmail.com';
  btn.addEventListener('click',function(){
    var done=function(){btn.textContent='Copied';setTimeout(function(){btn.textContent='Copy email address'},1800)};
    try{
      navigator.clipboard.writeText(email).then(done,function(){btn.textContent='Select the address above to copy'});
    }catch(e){btn.textContent='Select the address above to copy'}
  });
})();
