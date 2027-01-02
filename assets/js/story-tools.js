(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StoryTools=api;
})(globalThis,function(){
  'use strict';
  const definitions=Object.entries({
    get_player_state:'查询当前玩家的姓名、境界和所在地',
    list_inventory:'列出当前行囊的物品和数量',
    get_quest_status:'查询当前已接取的剧情任务和目标',
    lookup_known_place:'查询当前所在地点和落脚处'
  }).map(([name,description])=>({type:'function',function:{name,description,
    parameters:{type:'object',properties:{},additionalProperties:false}}}));

  const label=value=>typeof value==='string'||typeof value==='number'?String(value).slice(0,96):'';
  function snapshot(player,world){
    const inventory=Array.isArray(player.inventory)?player.inventory:[];
    const active=Array.isArray(player.storyQuests?.active)?player.storyQuests.active:[];
    return {
      get_player_state:{name:label(player.name),realm:label(player.realm),location:label(world.location)},
      list_inventory:{items:inventory.slice(0,32).map(item=>({name:label(item?.name??item),quantity:label(item?.qty??item?.quantity??item?.count??1)})),total:inventory.length},
      get_quest_status:{quests:active.slice(0,12).map(quest=>({name:label(quest.name),objective:label(quest.objective)}))},
      lookup_known_place:{location:label(world.location),spot:label(world.specificSpot)}
    };
  }

  function collector(){
    const calls=new Map();
    let finished=false;
    function collect(data){
      const choice=data.choices?.[0];
      if(!choice)return false;
      const parts=(choice.delta||choice.message)?.tool_calls;
      if(!parts?.length&&choice.finish_reason!=='tool_calls')return false;
      if(finished||!Array.isArray(parts||[])||(choice.finish_reason&&choice.finish_reason!=='tool_calls'))throw Error('工具响应顺序异常');
      for(const [position,part] of (parts||[]).entries()){
        const index=part.index??position;
        if(!Number.isInteger(index)||index<0||index>=6||part.type&&part.type!=='function')throw Error('工具调用格式无效');
        const call=calls.get(index)||{type:'function',id:'',function:{name:'',arguments:''}};
        if(part.id)call.id+=part.id;
        call.function.name+=part.function?.name||'';
        call.function.arguments+=part.function?.arguments||'';
        if(call.id.length>160||call.function.name.length>80||call.function.arguments.length>2048)throw Error('工具参数过长');
        calls.set(index,call);
      }
      finished=choice.finish_reason==='tool_calls';
      return true;
    }
    function result(){
      if(finished!==Boolean(calls.size))throw Error('工具调用不完整');
      return [...calls.values()];
    }
    return {collect,result};
  }

  async function generate(core,api,prepared,options,data,onChunk){
    const messages=prepared.result.messages.slice();
    const seen=new Set(),used=new Set();
    const trace=prepared.toolTrace=[];
    let available=prepared.result.budget.available;
    const signal=AbortSignal.any([options.signal,AbortSignal.timeout(120000)]);
    for(let step=0;step<=3;step++){
      const pass=collector();
      const text=await core.request(api,messages,{...options,signal,collectTools:pass.collect,onResponseText:undefined},onChunk?()=>{}:null);
      core.checkAbort(signal);
      const calls=pass.result();
      if(!calls.length){
        options.onResponseText?.(text);
        onChunk?.(text);
        return text;
      }
      if(step===3||calls.length+seen.size>6)throw Error('已达到本轮工具调用上限');
      const extra=[{role:'assistant',content:null,tool_calls:calls}];
      for(const call of calls){
        const name=call.function.name;
        if(!call.id||!Object.hasOwn(data,name)||!definitions.some(tool=>tool.function.name===name))throw Error('收到未知工具或缺少调用标识');
        if(seen.has(call.id)||used.has(name))throw Error('同一回合重复调用了相同工具');
        let args;
        try{args=JSON.parse(call.function.arguments);}catch{throw Error('工具参数不是有效 JSON');}
        if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('工具不接受额外参数');
        seen.add(call.id);used.add(name);trace.push(name);
        extra.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(data[name])});
      }
      available-=core.estimateTokens(JSON.stringify(extra));
      if(available<0)throw Error('工具结果超出上下文预算，请增大上下文或关闭工具');
      messages.push(...extra);
    }
  }
  return {definitions,snapshot,generate,collector};
});
