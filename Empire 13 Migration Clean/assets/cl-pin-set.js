(function () {
  'use strict';
  var root = document.querySelector('[data-cl-pin-set]');
  if (!root) return;
  // Existing cart-edit links edit one pin through the normal customizer.
  if (new URLSearchParams(window.location.search).get('cl_edit')) {
    var wrapper = document.querySelector('[data-cl-pin-builder]');
    if (wrapper) wrapper.remove(); else root.remove();
    ['.cl-pin-designer-head', '.cl-pin-savebar'].forEach(function (selector) {
      var element = document.querySelector(selector); if (element) element.remove();
    });
    return;
  }
  var modal = document.querySelector('[data-pin-modal]');
  var modalOpener = document.querySelector('[data-pin-open]');
  var actionFooter=document.querySelector('[data-pin-primary-footer]');
  var actionHome=document.querySelector('[data-pin-primary-home]');
  var actionSlot=document.querySelector('[data-pin-primary-slot]');
  function restoreActionHome() { if(actionHome && actionFooter) actionHome.appendChild(actionFooter); }
  function closeSummary() { if (modal && modal.open) modal.close(); if(modal) restoreActionHome(); }
  function openSummary() { if (modal && !modal.open) { if(actionSlot && actionFooter) actionSlot.appendChild(actionFooter); modal.showModal(); } }
  function focusDesigner() {
    closeSummary();
    var heading = document.querySelector('[data-pin-active]');
    if (heading && heading.parentElement && heading.parentElement.style.display === 'none') heading = root;
    if (heading) { heading.setAttribute('tabindex','-1'); heading.focus({preventScroll:true}); heading.scrollIntoView({behavior:'smooth',block:'center'}); }
  }
  if (modal && modalOpener) {
    modalOpener.addEventListener('click',openSummary);
    modal.addEventListener('close',restoreActionHome);
    document.querySelector('[data-pin-close]').addEventListener('click',closeSummary);
    modal.addEventListener('click',function (event) { if (event.target === modal) { var rect=modal.getBoundingClientRect(); if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) closeSummary(); } });
  }
  // The merchant places the summary through GemPages. Never move that render.
  var config = JSON.parse(root.querySelector('[data-pin-config]').textContent);
  var item = config.item || 'pin', itemsLabel = config.items || 'pins';
  var itemTitle = item.charAt(0).toUpperCase() + item.slice(1);
  var isPendant = item === 'pendant';
  var builderWrapper = document.querySelector('[data-cl-pin-builder]');
  function integrateSummary() {
    if (!builderWrapper || builderWrapper.dataset.pinIntegrated !== 'true') return;
    builderWrapper.classList.add('is-connected');
    builderWrapper.classList.toggle('is-configuring', document.documentElement.dataset.clWorkflowState === 'configure');
    var grid = document.querySelector('.cl-wf-grid-target');
    var upload = document.querySelector('.cl-wf-upload');
    var left = document.querySelector('.cl-wf-grid-ai');
    var right = document.querySelector('.cl-wf-grid-config');
    if (!grid || !upload || !left || !right || !right.contains(builderWrapper)) return;
    grid.classList.add('cl-pin-manual-grid');
    // The existing upload render joins the artwork column; the summary stays put.
    if (!left.contains(upload)) left.insertBefore(upload, left.firstChild);
    var previewHeading = document.querySelector('.cl-wf-grid-preview h2');
    if (previewHeading && /^preview your sign$/i.test(previewHeading.textContent.trim())) previewHeading.textContent = 'Preview your ' + item;
  }
  document.addEventListener('cl:workflow:state',function(){integrateSummary();if(primary)render();});
  document.addEventListener('DOMContentLoaded', integrateSummary);
  integrateSummary();
  var count = 1, active = 0, drafts = [], quantities = [], busy = false, verified = false;
  var rules = [], setId = 'pins-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  var designTiles = root.querySelector('[data-pin-designs]');
  var status = root.querySelector('[data-pin-status]');
  var primary = document.querySelector('[data-pin-primary]');
  var previewSave=null,previewActions=document.querySelector('[data-cl-ai-actions]');
  if(previewActions){previewSave=document.createElement('button');previewSave.type='button';previewSave.className='cl-pin-preview-save';previewSave.setAttribute('data-pin-preview-save','');previewSave.setAttribute('aria-label','Save current ' + item + ' design');previewSave.disabled=true;previewActions.appendChild(previewSave);}
  var hoverPreview=null,hoverImage=null,hoverCaption=null,previewDialog=null,dialogImage=null,dialogCaption=null;
  function hideHoverPreview(){if(hoverPreview)hoverPreview.hidden=true;}
  function ensurePreviewLayers(){
    if(hoverPreview||!document.body)return;
    hoverPreview=document.createElement('div');hoverPreview.className='cl-pin-hover-preview';hoverPreview.id='cl-pin-design-hover';hoverPreview.hidden=true;hoverPreview.setAttribute('role','tooltip');
    hoverImage=document.createElement('img');hoverCaption=document.createElement('span');hoverPreview.appendChild(hoverImage);hoverPreview.appendChild(hoverCaption);document.body.appendChild(hoverPreview);
    previewDialog=document.createElement('dialog');previewDialog.className='cl-pin-preview-dialog';previewDialog.setAttribute('aria-label','Enlarged ' + item + ' design');
    var close=document.createElement('button');close.type='button';close.className='cl-pin-preview-close';close.textContent='×';close.setAttribute('aria-label','Close design preview');close.addEventListener('click',function(){previewDialog.close()});
    dialogImage=document.createElement('img');dialogCaption=document.createElement('p');previewDialog.appendChild(close);previewDialog.appendChild(dialogImage);previewDialog.appendChild(dialogCaption);document.body.appendChild(previewDialog);
    previewDialog.addEventListener('click',function(event){if(event.target===previewDialog)previewDialog.close()});
    document.addEventListener('keydown',function(event){if(event.key==='Escape')hideHoverPreview()});
    document.addEventListener('scroll',hideHoverPreview,true);window.addEventListener('resize',hideHoverPreview);
  }
  function showHoverPreview(target,draft,index){
    ensurePreviewLayers();if(!hoverPreview)return;
    var rect=target.getBoundingClientRect(),size=Math.min(380,window.innerWidth-24,window.innerHeight-72);
    hoverImage.src=draft.preview;hoverImage.alt='Enlarged design for '+item+' '+(index+1);hoverCaption.textContent=itemTitle+' '+(index+1);
    var left=rect.right+12;if(left+size>window.innerWidth-12)left=rect.left-size-12;
    left=Math.max(12,Math.min(left,window.innerWidth-size-12));
    var top=Math.max(12,Math.min(rect.top,window.innerHeight-size-56));
    hoverPreview.style.setProperty('width',size+'px','important');hoverPreview.style.setProperty('left',left+'px','important');hoverPreview.style.setProperty('top',top+'px','important');hoverPreview.hidden=false;
  }
  function openDesignPreview(draft,index){ensurePreviewLayers();if(!previewDialog)return;hideHoverPreview();dialogImage.src=draft.preview;dialogImage.alt='Enlarged design for '+item+' '+(index+1);dialogCaption.textContent=itemTitle+' '+(index+1);if(!previewDialog.open)previewDialog.showModal();}

  function money(cents) { return new Intl.NumberFormat(document.documentElement.lang || 'en-US', {style:'currency',currency:config.currency}).format(cents / 100); }
  function unit(qty) {
    var off = 0;
    rules.forEach(function (rule) { if (qty >= rule.qty) off = rule.off; });
    return config.base - off;
  }
  function message(text) { status.textContent = text || ''; }
  function engine() { return window.CL_PIN_DESIGNER; }
  function designQty(index) { return quantities[index] || 1; }
  function totalPins() { var total=0; for(var i=0;i<count;i++) total+=designQty(i); return total; }
  function makeButton(label,text,handler) {
    var button=document.createElement('button'); button.type='button'; button.textContent=text;
    button.setAttribute('aria-label',label); button.disabled=busy||!engine();
    button.addEventListener('click',handler); return button;
  }
  function changeQuantity(index,delta) {
    perform(async function () { quantities[index]=Math.max(1,designQty(index)+delta); });
  }
  function removeDesign(index) {
    perform(async function () {
      if(index!==active) await preserveCurrent();
      drafts.splice(index,1); quantities.splice(index,1);
      if(count>1) count--; else { drafts=[];quantities=[]; }
      active=Math.min(index,count-1); engine().load(drafts[active]||null);
      message('Design removed.');
    });
  }
  function designSaved(index) {
    var saved=drafts[index],live=engine();
    return !!saved && (index!==active || !live || !live.revision || (saved.revision||0)===live.revision());
  }
  function isSetReady() { for(var i=0;i<count;i++) if(!designSaved(i)) return false; return true; }
  function render() {
    hideHoverPreview();
    if (designTiles) designTiles.replaceChildren();
    var pinCount=totalPins(), price=unit(pinCount);
    for (var i = 0; i < count; i++) {
      (function(index){
        var draft=drafts[index],qty=designQty(index),card=document.createElement('article');
        card.className='cl-pin-design-card';
        var tile=makeButton((draft?'Edit':'Design')+' '+item+' '+(index+1),'',function(){switchPin(index)});
        tile.className='cl-pin-card'+(index===active?' is-active':'');tile.setAttribute('aria-pressed',String(index===active));
        if(draft){var thumb=document.createElement('img');thumb.src=draft.preview;thumb.alt='Saved design for '+item+' '+(index+1);tile.appendChild(thumb);}
        else{var empty=document.createElement('span');empty.className='cl-pin-card__empty';empty.textContent='+';tile.appendChild(empty);}
        if(qty>1){var badge=document.createElement('span');badge.className='cl-pin-multiplier';badge.textContent=qty+'×';badge.setAttribute('aria-label',qty+' copies of this design');tile.appendChild(badge);}
        var title=document.createElement('strong');title.textContent=itemTitle+' '+(index+1);tile.appendChild(title);
        var savedText=document.createElement('span');savedText.textContent=draft?(designSaved(index)?'Design saved · Edit':'Unsaved changes'):'Add your design';tile.appendChild(savedText);card.appendChild(tile);
        if(draft){
          tile.setAttribute('aria-describedby','cl-pin-design-hover');
          tile.addEventListener('mouseenter',function(){if(window.matchMedia&&window.matchMedia('(hover: hover) and (pointer: fine)').matches)showHoverPreview(tile,draft,index)});
          tile.addEventListener('mouseleave',hideHoverPreview);
          tile.addEventListener('focus',function(){if(tile.matches(':focus-visible'))showHoverPreview(tile,draft,index)});tile.addEventListener('blur',hideHoverPreview);
          var enlarge=makeButton('Enlarge '+item+' '+(index+1),'⤢',function(){openDesignPreview(draft,index)});enlarge.className='cl-pin-design-enlarge';enlarge.setAttribute('aria-haspopup','dialog');card.appendChild(enlarge);
        }

        var quantity=document.createElement('div');quantity.className='cl-pin-design-quantity';
        var minus=makeButton('Decrease quantity for design '+(index+1),'−',function(){changeQuantity(index,-1)});minus.disabled=minus.disabled||qty===1;
        var value=document.createElement('output');value.textContent=String(qty);value.setAttribute('aria-label','Quantity for design '+(index+1));
        quantity.appendChild(minus);quantity.appendChild(value);quantity.appendChild(makeButton('Increase quantity for design '+(index+1),'+',function(){changeQuantity(index,1)}));card.appendChild(quantity);
        var remove=makeButton('Remove design '+(index+1),'Remove',function(){removeDesign(index)});remove.className='cl-pin-design-remove';card.appendChild(remove);
        if(designTiles) designTiles.appendChild(card);
      })(i);
    }
    root.querySelector('[data-pin-total]').textContent=verified?money(price*pinCount):(config.eligible?'Checking pricing…':'Unavailable');
    root.querySelector('[data-pin-unit]').textContent=verified?money(price)+' each':'';
    root.querySelector('[data-pin-total-qty]').textContent=String(pinCount);
    root.querySelector('[data-pin-subtotal]').textContent=verified?money(config.base*pinCount):'—';
    var savings = root.querySelector('[data-pin-savings]');
    if (savings) savings.textContent=verified?'− '+money((config.base-price)*pinCount):'—';
    document.querySelector('[data-pin-active]').textContent = (config.designHeading || 'Design pin {current} of {total}').replace(/\{current\}/g,String(active + 1)).replace(/\{total\}/g,String(count));

    document.querySelector('[data-pin-copy]').disabled = busy || active === 0 || !drafts[active - 1] || !engine();
    root.querySelectorAll('[data-pin-count],[data-pin-more]').forEach(function (button) { button.disabled = busy; button.setAttribute('aria-pressed',String((Number(button.dataset.pinCount) === 3 ? pinCount >= 3 : Number(button.dataset.pinCount) === pinCount))); });
    var ready = 0; for (var j = 0; j < count; j++) if (designSaved(j)) ready++;
    root.querySelector('[data-pin-progress]').textContent = ready + ' of ' + count + ' designs saved';
    var readyToOrder=isSetReady();
    primary.dataset.mode=readyToOrder?'cart':'save';
    primary.textContent=busy?'Working…':readyToOrder?('Add '+pinCount+' '+(pinCount===1?item:itemsLabel)+' to cart'+(verified?' · '+money(price*pinCount):'')):(active+1<count?'Save & design next '+item+' →':'Save design ✓');
    var live=engine(),workflow=document.documentElement.dataset && document.documentElement.dataset.clWorkflowState;
    var canSave=live && live.hasArtwork() && (!live.isPreparing || !live.isPreparing()) && (!workflow || workflow==='configure');
    primary.disabled=busy || !live || (readyToOrder?!verified:!canSave);
    if(previewSave){var saved=designSaved(active);previewSave.textContent=saved?'✓ Saved':busy?'Saving…':'Save design';previewSave.disabled=busy||!canSave||saved;previewSave.setAttribute('data-saved',String(saved));}

  }
  async function preserveCurrent() {
    if (engine().hasArtwork()) drafts[active] = await engine().capture();
  }
  async function perform(work) {
    if (busy || !engine()) return;
    busy = true; message(''); render();
    try { await work(); }
    catch (error) { message(error.message || 'Please try again.'); }
    finally { busy = false; render(); }
  }
  function switchPin(index) {
    if (index === active) { focusDesigner(); return; }
    perform(async function () { await preserveCurrent(); active = index; engine().load(drafts[active] || null); focusDesigner(); });
  }
  root.querySelectorAll('[data-pin-count]').forEach(function (button) {
    button.addEventListener('click',function () {
      perform(async function () { await preserveCurrent(); count = Number(button.dataset.pinCount); quantities=[]; active = Math.min(active,count - 1); engine().load(drafts[active] || null); });
    });
  });
  root.querySelector('[data-pin-more]').addEventListener('click',function () {
    perform(async function () { await preserveCurrent(); count++; quantities[count-1]=1; active = count - 1; engine().load(drafts[active] || null); });
  });
  function saveCurrent() {
    perform(async function () {
      drafts[active] = await engine().capture();
      var next=-1; for(var i=0;i<count;i++) if(!drafts[i]) { next=i; break; }
      if(next!==-1) { active=next; engine().load(drafts[active]||null); focusDesigner(); }
      if (isSetReady()) openSummary();
      message(isSetReady()?'Your set is ready to add to cart.':'Design saved. Continue with your next '+item+'.');
    });
  }
  primary.addEventListener('click',function(){if(isSetReady())addSetToCart();else saveCurrent();});
  if(previewSave)previewSave.addEventListener('click',saveCurrent);
  document.addEventListener('cl:pin-set:save-request',saveCurrent);
  document.querySelector('[data-pin-copy]').addEventListener('click',function () {
    perform(async function () { if (!drafts[active - 1]) return; engine().load(drafts[active - 1]); drafts[active] = await engine().capture(); message('Previous design copied. You can edit it or save and continue.'); });
  });
  function addSetToCart() {
    perform(async function () {
      await preserveCurrent();
      if (!verified || drafts.slice(0,count).filter(Boolean).length !== count) throw new Error('Save a design for every '+item+' first.');
      // Each pin has its own batch so cart editing replaces only that pin.
      var items = drafts.slice(0,count).map(function (draft,index) {
        var properties = Object.assign({},draft.properties);
        properties._cl_batch = setId + '-design-' + (index + 1);
        properties._cl_pin_set = setId;
        properties[itemTitle + ' design'] = String(index + 1) + ' of ' + count;
        return {id:draft.variantId,quantity:designQty(index),properties:properties};
      });
      var response = await fetch((window.Shopify && Shopify.routes.root || '/') + 'cart/add.js', {method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({items:items})});
      if (!response.ok) { var failure = await response.json().catch(function () { return {}; }); throw new Error(failure.description || 'Your '+itemsLabel+' could not be added. Please try again.'); }
      // Guard against an accidental second click adding the same set twice.
      drafts = []; quantities = []; active = 0; setId = 'pins-' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); engine().load(null);
      closeSummary();
      message('Your '+item+' set was added to the cart.');
      if (window.AMP_API && typeof AMP_API.OPEN_CART === 'function') AMP_API.OPEN_CART(); else window.location.href = '/cart';
    });
  }
  // ?cl_reorder=<id>: the CityLocs reorder page saved a past design in localStorage
  // ('clReorder', 2h TTL). Load it into the first slot once; the customer then saves
  // it, adds more designs/quantities and checks out as usual. Inert without the param.
  var reorderDone = false;
  function tryReorder() {
    if (reorderDone || !engine() || !engine().loadReorder) return;
    reorderDone = true;
    try {
      var id = new URLSearchParams(window.location.search).get('cl_reorder');
      if (!id) return;
      var j = JSON.parse(window.localStorage.getItem('clReorder') || 'null');
      if (!j || j.id !== id || !j.design || !/^https:\/\//.test(j.design.print || '')) return;
      if (!(Date.now() - j.at < 2 * 3600 * 1000)) return;
      if (!engine().loadReorder(j.design)) return;
      var note = document.createElement('div');
      note.setAttribute('data-cl-ai-edit-banner', ''); note.setAttribute('role', 'status');
      note.style.cssText = 'margin:0 0 14px;padding:12px 16px;border-radius:10px;background:#eef4fb;border:1px solid #bcdcff;color:#15528f;font-size:14px;font-weight:600';
      note.textContent = 'Reordering your design' + (j.orderName ? ' from order ' + j.orderName : '') + '. Choose your quantity, then save and add to cart.';
      root.parentNode.insertBefore(note, root);
    } catch (e) {}
  }
  document.addEventListener('cl:pin-designer:changed',render);
  document.addEventListener('cl:pin-designer:ready',function () { render(); tryReorder(); });
  tryReorder();
  if (isPendant) { verified = true; render(); return; }
  if (!config.eligible) { message('Pin set pricing is not available yet. Please check back shortly.'); render(); return; }
  var pricingController = new AbortController();
  var pricingTimeout = setTimeout(function () { pricingController.abort(); }, 10000);
  fetch((window.Shopify && Shopify.routes.root || '/') + 'apps/citylocs/discount-info?tags=' + encodeURIComponent(JSON.stringify([config.tag])),{headers:{Accept:'application/json'},signal:pricingController.signal})
    .then(function (response) { if (!response.ok) throw new Error('Pricing unavailable'); return response.json(); })
    .then(function (data) {
      if (!config.eligible || data.tag !== config.tag || !Array.isArray(data.discountBreak) || !Array.isArray(data.discountAmount)) throw new Error('Pricing rule missing');
      rules = data.discountBreak.map(function (qty,i) { return {qty:Number(qty),off:Math.round(Number(data.discountAmount[i]) * 100)}; }).sort(function (a,b) { return a.qty - b.qty; });
      if (config.base !== 2499 || unit(1) !== 2499 || unit(2) !== 1999 || unit(3) !== 1899 || unit(4) !== 1899) throw new Error('Pin pricing needs review before ordering.');
      verified = true; render();
    }).catch(function () { message('We could not verify pin pricing. Refresh to try again.'); render(); }).finally(function () { clearTimeout(pricingTimeout); });
  render();
})();
