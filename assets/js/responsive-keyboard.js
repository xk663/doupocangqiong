/** Detect an actual soft-keyboard viewport change, not merely input focus. */
class KeyboardManager {
  constructor() {
    this.isKeyboardVisible=false;
    this.windowWidth=window.innerWidth;
    this.windowHeight=window.innerHeight;
    this.viewportHeight=window.visualViewport?.height||window.innerHeight;
    this.setupListeners();
  }
  setupListeners() {
    // Let a tap on the send button finish before restoring the full layout.
    document.addEventListener('focus',()=>{
      // Capture before keyboards that resize the entire window change clientHeight.
      if(document.activeElement?.id==='tavern-input'){
        this.rememberReadingPosition(document.getElementById('tavern-messages'));
      }
      if(!this.isKeyboardVisible||this.isInput(document.activeElement))this.update();
    },true);
    document.addEventListener('scroll',event=>{
      if(event.target.id==='tavern-messages'&&document.activeElement?.id==='tavern-input'){
        this.rememberReadingPosition(event.target);
      }
    },true);
    document.addEventListener('blur',()=>setTimeout(()=>this.update(),100),true);
    window.addEventListener('resize',()=>this.update());
    window.visualViewport?.addEventListener('resize',()=>this.update());
    window.visualViewport?.addEventListener('scroll',()=>this.update());
  }
  rememberReadingPosition(list) {
    this.followLatest=list && list.scrollHeight-list.clientHeight-list.scrollTop<=48;
  }
  isInput(target) {
    if(!target||target.disabled||target.readOnly)return false;
    if(target.isContentEditable||target.tagName==='TEXTAREA')return true;
    return target.tagName==='INPUT'&&!['button','submit','reset','checkbox','radio','range','color','file','hidden'].includes(target.type);
  }
  update() {
    const height=window.innerHeight,width=window.innerWidth,viewport=window.visualViewport,vh=viewport?.height||height;
    if(Math.abs(width-this.windowWidth)>80){
      this.windowWidth=width;
      this.windowHeight=height;
      this.viewportHeight=height;
    }
    const editable=this.isInput(document.activeElement),touch=window.matchMedia?.('(any-pointer: coarse)').matches||window.navigator?.maxTouchPoints>0,wasVisible=this.isKeyboardVisible;
    if(!editable||!touch||(viewport?.scale||1)!==1){
      this.handleKeyboardHide();
      if(!wasVisible){this.windowHeight=height;this.viewportHeight=vh;}
      return;
    }
    const threshold=Math.max(100,this.windowHeight*.15);
    if(Math.max(height-vh,this.windowHeight-height,this.viewportHeight-vh)>threshold){
      this.handleKeyboardShow(vh,viewport?.offsetTop||0);
    }else this.handleKeyboardHide();
  }
  handleKeyboardShow(height,top) {
    this.isKeyboardVisible=true;
    const {style,classList}=document.body;
    const resized=style.getPropertyValue('--keyboard-height')!==height+'px';
    style.setProperty('--keyboard-height',height+'px');
    style.setProperty('--keyboard-top',top+'px');
    classList.add('keyboard-active');
    const field=document.activeElement;
    if(field.id==='tavern-input'){
      if(resized&&this.followLatest){
        const list=document.getElementById('tavern-messages');
        if(list)list.scrollTo({top:list.scrollHeight,behavior:'instant'});
      }
    }else if((resized||this.lastField!==field)&&field.scrollIntoView){
      // Panels such as the atlas also change layout on visualViewport.resize.
      window.requestAnimationFrame(()=>{
        if(this.isKeyboardVisible&&document.activeElement===field){
          field.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
        }
      });
    }
    this.lastField=field;
  }
  handleKeyboardHide() {
    if(!this.isKeyboardVisible)return;
    this.isKeyboardVisible=false;
    this.lastField=null;
    const {style,classList}=document.body;
    classList.remove('keyboard-active');
    style.removeProperty('--keyboard-height');
    style.removeProperty('--keyboard-top');
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{window.keyboardManager=new KeyboardManager();});
else window.keyboardManager=new KeyboardManager();
