// Translates the GLSL ES in the game's materials into WGSL, so that both
// renderers share every shader. It covers the subset in docs/gpu.md.
//
// translate(source) returns the code of both stages, plus the uniforms,
// textures and attributes that they really use.

// ---------------------------------------------------------------- Reading

const words=new Set(('NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await become binding_array cast catch class co_await co_return co_yield coherent column_major common compile compile_fragment concept const_cast consteval constexpr constinit crate debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export extends extern external fallthrough filter final finally friend from fxgroup get goto groupshared highp impl implements import inline instanceof interface layout lowp macro macro_rules match mediump meta mod module move mut mutable namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null nullptr of operator package packoffset partial pass patch pixelfragment precise precision premerge priv protected pub public readonly ref regardless register reinterpret_cast require resource restrict self set shared sizeof smooth snorm static static_assert static_cast std subroutine super target template this thread_local throw trait try type typedef typeid typename typeof union unless unorm unsafe unsized use using varying virtual volatile wgsl where with writeonly yield '+
  'alias break case const const_assert continue continuing default diagnostic discard else enable false fn for if let loop override requires return struct switch true var while '+
  'array atomic bool f16 f32 i32 u32 vec2f vec3f vec4f vec2i vec3i vec4i vec2u vec3u vec4u mat2x2f mat3x3f mat4x4f ptr sampler sampler_comparison texture_2d function private storage uniform workgroup read write read_write '+
  'abs acos all any atan atan2 bitcast ceil clamp cos cosh cross degrees determinant distance dot dpdx dpdy exp exp2 faceForward floor fma fract fwidth inverseSqrt length log log2 max min mix modf normalize pow quantizeToF16 radians reflect refract reverseBits round saturate select sign sin sinh smoothstep sqrt step tan tanh textureDimensions textureLoad textureSample textureSampleBias textureSampleCompareLevel textureSampleGrad textureSampleLevel transpose trunc vec2 vec3 vec4 input out vs fs').split(' '));
const safe=name=>words.has(name)||name.startsWith('__')?name+'_':name;

const lexer=/\s+|\/\/[^\n]*|\/\*[^]*?\*\/|(0[xX][\da-fA-F]+[uU]?|(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?[fF]?|\d+[eE][+-]?\d+[fF]?|\d+[uU]?)|([A-Za-z_]\w*)|(<<=|>>=|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||\^\^|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|[-+*\/%<>=!&|^~?:;,.(){}\[\]])/y;
function lex(text){
  const out=[];lexer.lastIndex=0;
  while(lexer.lastIndex<text.length){
    const at=lexer.lastIndex,m=lexer.exec(text);
    if(!m)throw new Error('GLSL: unexpected character near '+text.slice(at,at+40));
    if(m[1])out.push({k:'n',v:m[1]});else if(m[2])out.push({k:'i',v:m[2]});else if(m[3])out.push({k:'o',v:m[3]});
  }
  return out;
}

function preprocess(source,defines){
  const macros=new Map();
  for(const [k,v] of Object.entries(defines))if(v!==false)macros.set(k,{body:lex(String(v===true?1:v))});
  const text=source.replace(/\/\*[^]*?\*\//g,' ').replace(/\\\n/g,' '),out=[],stack=[];
  const on=()=>stack.every(s=>s.on);
  const test=expression=>{
    const code=expression.replace(/\/\/.*/,'').replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g,(_,a,b)=>macros.has(a||b)?'1':'0')
      .replace(/[A-Za-z_]\w*/g,n=>macros.has(n)?macros.get(n).body.map(t=>t.v).join(' ')||'0':'0');
    if(!/^[\s\d.()!&|<>=+\-*\/%]*$/.test(code))throw new Error('GLSL: cannot evaluate #if '+expression);
    return evaluate(code);
  };
  const expand=(tokens,hide)=>{
    const done=[];
    for(let i=0;i<tokens.length;i++){
      const t=tokens[i],m=t.k==='i'&&!hide.has(t.v)&&macros.get(t.v);
      if(!m){done.push(t);continue}
      const inner=new Set(hide).add(t.v);
      if(!m.args){done.push(...expand(m.body,inner));continue}
      if(tokens[i+1]?.v!=='('){done.push(t);continue}
      const args=[[]];let depth=0;i++;
      for(;i<tokens.length;i++){
        const v=tokens[i].v;
        if(v==='('&&!depth++)continue;
        if(v===')'&&!--depth)break;
        if(v===','&&depth===1)args.push([]);else args[args.length-1].push(tokens[i]);
      }
      done.push(...expand(m.body.flatMap(b=>{const at=m.args.indexOf(b.v);return at<0?[b]:expand(args[at]||[],hide)}),inner));
    }
    return done;
  };
  let run=[];
  const flush=()=>{if(run.length){for(const t of expand(lex(run.join('\n')),new Set()))out.push(t);run=[]}};
  for(const line of text.split('\n')){
    const d=/^\s*#\s*(\w+)\s*(.*)$/.exec(line);
    if(!d){if(on())run.push(line);continue}
    const [,name,rest]=d;
    if(name==='ifdef'||name==='ifndef'||name==='if'){
      const live=on(),value=live&&(name==='if'?!!test(rest):macros.has(rest.trim().split(/\W/)[0])===(name==='ifdef'));
      stack.push({on:value,taken:value||!live});
    }else if(name==='else'||name==='elif'){
      const top=stack.pop(),value=!top.taken&&(name==='else'||on()&&!!test(rest));
      stack.push({on:value,taken:top.taken||value});
    }else if(name==='endif')stack.pop();
    else if(on()){
      flush();
      const m=/^(\w+)(?:\(([^)]*)\))?\s*(.*)$/.exec(rest.replace(/\/\/.*/,''));
      if(name==='define')macros.set(m[1],{args:m[2]===undefined?null:m[2].split(',').map(a=>a.trim()),body:lex(m[3])});
      else if(name==='undef')macros.delete(rest.trim());
      else if(name!=='extension'&&name!=='version'&&name!=='pragma')throw new Error('GLSL: #'+name+' is not supported');
    }
  }
  flush();
  return out;
}
// The arithmetic and logic of an #if line.
function evaluate(code){
  const t=code.match(/\d+\.?\d*|&&|\|\||==|!=|<=|>=|[()!<>+\-*\/%]/g)||[];let i=0;
  const levels=[['||'],['&&'],['==','!='],['<','>','<=','>='],['+','-'],['*','/','%']];
  const apply={'||':(a,b)=>a||b,'&&':(a,b)=>a&&b,'==':(a,b)=>a===b,'!=':(a,b)=>a!==b,'<':(a,b)=>a<b,'>':(a,b)=>a>b,'<=':(a,b)=>a<=b,'>=':(a,b)=>a>=b,'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'%':(a,b)=>a%b};
  const unary=()=>{
    const v=t[i++];
    if(v==='!')return Number(!unary());
    if(v==='-')return -unary();
    if(v==='('){const x=level(0);i++;return x}
    return Number(v);
  };
  const level=n=>{
    if(n===levels.length)return unary();
    let a=level(n+1);
    while(levels[n].includes(t[i])){const op=t[i++];a=Number(apply[op](a,level(n+1)))}
    return a;
  };
  return level(0);
}

// ---------------------------------------------------------------- Types

const wgslTypes={void:'void',float:'f32',int:'i32',uint:'u32',bool:'bool',
  vec2:'vec2f',vec3:'vec3f',vec4:'vec4f',ivec2:'vec2i',ivec3:'vec3i',ivec4:'vec4i',uvec2:'vec2u',uvec3:'vec3u',uvec4:'vec4u',
  bvec2:'vec2<bool>',bvec3:'vec3<bool>',bvec4:'vec4<bool>',sampler2D:'texture_2d<f32>',sampler2DShadow:'texture_depth_2d'};
for(let c=2;c<5;c++)for(let r=2;r<5;r++)wgslTypes[`mat${c}x${r}`]=`mat${c}x${r}f`;
const canonical=t=>/^mat\d$/.test(t)?t+'x'+t[3]:t;
const isType=t=>t in wgslTypes||/^mat\d$/.test(t);
const arrayOf=t=>{const m=/^(.*)\[(.*)\]$/.exec(t);return m&&{base:m[1],size:m[2]}};
const typeName=t=>{const a=arrayOf(t);return a?`array<${typeName(a.base)},${a.size}>`:wgslTypes[t]};
const isMatrix=t=>t.startsWith('mat');
const size=t=>isMatrix(t)?Number(t[3])*Number(t[5]):/vec\d$/.test(t)?Number(t.at(-1)):1;
const baseOf=t=>/^i(nt|vec)/.test(t)?'int':/^u(int|vec)/.test(t)?'uint':/^b(ool|vec)/.test(t)?'bool':'float';
const vector=(base,n)=>n===1?base:({float:'',int:'i',uint:'u',bool:'b'})[base]+'vec'+n;
const short=t=>t.replace(/^float$/,'f').replace(/^int$/,'i').replace(/^uint$/,'u').replace(/^bool$/,'b').replace(/vec/,'v').replace(/^mat/,'m').replace('sampler2D','s').replace(/[[\]]/g,'_');

// ---------------------------------------------------------------- Parsing

const binary=[['||'],['^^'],['&&'],['|'],['^'],['&'],['==','!='],['<','>','<=','>='],['<<','>>'],['+','-'],['*','/','%']];
const assigns=new Set(['=','+=','-=','*=','/=','%=','&=','|=','^=','<<=','>>=']);
const qualifiers=new Set(['highp','mediump','lowp','const','in','flat','smooth','invariant']);

class Parser{
  constructor(tokens){this.t=tokens;this.i=0}
  get v(){return this.t[this.i]?.v}
  is(v){return this.t[this.i]?.v===v&&this.t[this.i].k!=='n'}
  take(v){if(this.is(v)){this.i++;return true}return false}
  want(v){if(!this.take(v))throw new Error(`GLSL: expected ${v} at "${this.t.slice(Math.max(0,this.i-12),this.i+6).map(t=>t.v).join(' ')}"`)}
  name(){const t=this.t[this.i++];if(t?.k!=='i')throw new Error('GLSL: expected a name, found '+t?.v+' after '+this.t.slice(Math.max(0,this.i-12),this.i-1).map(t=>t.v).join(' '));return t.v}
  dims(type){while(this.take('[')){if(this.take(']')){type+='[]';continue}const n=this.t.slice(this.i);let e='';while(!this.is(']'))e+=this.t[this.i++].v;this.i++;type+=`[${e}]`}return type}
  type(){return this.dims(canonical(this.name()))}

  unit(){
    const items=[];
    while(this.i<this.t.length){
      if(this.take(';'))continue;
      if(this.is('precision')){while(!this.take(';'))this.i++;continue}
      let storage='';
      for(;;){
        if(this.is('uniform')||this.is('varying')||this.is('attribute')){storage=this.name();continue}
        if(this.is('const')){storage='const';this.i++;continue}
        if(qualifiers.has(this.v)){this.i++;continue}
        break;
      }
      const type=this.type(),name=this.name();
      if(this.take('(')){
        const params=[];
        while(!this.take(')')){
          let mode='in';
          while(this.v==='out'||this.v==='inout'||qualifiers.has(this.v)){if(this.v[0]==='o'||this.v==='inout')mode=this.v;this.i++}
          let p=this.type();
          if(p==='void'&&this.is(')'))continue;
          const n=this.is(',')||this.is(')')?'unused'+params.length:this.name();
          p=this.dims(p);params.push({name:n,type:p,mode});this.take(',');
        }
        if(this.take(';'))continue;
        items.push({k:'function',type,name,params,body:this.block()});
      }else{
        this.i--;
        do{const n=this.name(),t=this.dims(type);items.push({k:'global',storage,type:t,name:n,init:this.take('=')?this.ternary():null})}while(this.take(','));
        this.want(';');
      }
    }
    return items;
  }
  block(){this.want('{');const body=[];while(!this.take('}'))body.push(this.statement());return {k:'block',body}}
  declares(){
    let i=this.i;while(qualifiers.has(this.t[i]?.v))i++;
    if(!isType(this.t[i]?.v)||this.t[i].k!=='i')return false;
    i++;while(this.t[i]?.v==='['){while(this.t[i].v!==']')i++;i++}
    return this.t[i]?.k==='i';
  }
  declaration(){
    let constant=false;while(qualifiers.has(this.v)){if(this.v==='const')constant=true;this.i++}
    const type=this.type(),list=[];
    do{const name=this.name(),t=this.dims(type);list.push({name,type:t,init:this.take('=')?this.assignment():null})}while(this.take(','));
    this.want(';');
    return {k:'declare',list,constant};
  }
  statement(){
    if(this.is('{'))return this.block();
    if(this.take(';'))return {k:'block',body:[]};
    if(this.take('if')){
      this.want('(');const test=this.expression();this.want(')');
      const yes=this.statement(),no=this.take('else')?this.statement():null;
      return {k:'if',test,yes,no};
    }
    if(this.take('for')){
      this.want('(');
      const init=this.take(';')?null:this.declares()?this.declaration():this.simple();
      const test=this.is(';')?null:this.expression();this.want(';');
      const step=this.is(')')?null:this.expression();this.want(')');
      return {k:'for',init,test,step,body:this.statement()};
    }
    if(this.take('while')){this.want('(');const test=this.expression();this.want(')');return {k:'for',init:null,test,step:null,body:this.statement()}}
    if(this.take('return')){const value=this.is(';')?null:this.expression();this.want(';');return {k:'return',value}}
    for(const word of ['discard','break','continue'])if(this.take(word)){this.want(';');return {k:word}}
    return this.declares()?this.declaration():this.simple();
  }
  simple(){const e=this.expression();this.want(';');return {k:'expression',e}}
  expression(){let e=this.assignment();while(this.take(','))e={k:'comma',a:e,b:this.assignment()};return e}
  assignment(){
    const a=this.ternary();
    if(this.t[this.i]?.k==='o'&&assigns.has(this.v)){const op=this.t[this.i++].v;return {k:'assign',op,a,b:this.assignment()}}
    return a;
  }
  ternary(){
    const test=this.binary(0);
    if(!this.take('?'))return test;
    const yes=this.assignment();this.want(':');
    return {k:'ternary',test,yes,no:this.assignment()};
  }
  binary(level){
    if(level===binary.length)return this.unary();
    let a=this.binary(level+1);
    while(this.t[this.i]?.k==='o'&&binary[level].includes(this.v)){const op=this.t[this.i++].v;a={k:'binary',op,a,b:this.binary(level+1)}}
    return a;
  }
  unary(){
    for(const op of ['-','+','!','~'])if(this.take(op))return {k:'unary',op,a:this.unary()};
    for(const op of ['++','--'])if(this.take(op))return {k:'assign',op:op[0]+'=',a:this.unary(),b:{k:'one'}};
    let e=this.primary();
    for(;;){
      if(this.take('.')){e={k:'member',a:e,name:this.name()};continue}
      if(this.take('[')){e={k:'index',a:e,b:this.expression()};this.want(']');continue}
      if(this.is('++')||this.is('--')){e={k:'after',op:this.t[this.i++].v[0]+'=',a:e};continue}
      return e;
    }
  }
  primary(){
    const t=this.t[this.i];
    if(!t)throw new Error('GLSL: unexpected end');
    if(t.k==='n'){this.i++;return {k:'number',v:t.v}}
    if(this.take('(')){const e=this.expression();this.want(')');return e}
    let name=this.name();
    if(name==='true'||name==='false')return {k:'bool',v:name};
    if(isType(name)&&(this.is('(')||this.is('[')))name=this.dims(canonical(name));
    if(!this.take('('))return {k:'name',name};
    const args=[];
    while(!this.take(')')){args.push(this.assignment());this.take(',')}
    return {k:'call',name,args};
  }
}

// ---------------------------------------------------------------- Writing

const sameType=new Set('radians degrees sin cos tan asin acos sinh cosh tanh exp log exp2 log2 sqrt abs sign floor trunc ceil fract normalize'.split(' '));
const compare={lessThan:'<',lessThanEqual:'<=',greaterThan:'>',greaterThanEqual:'>=',equal:'==',notEqual:'!='};
const builtinUniforms={modelMatrix:'mat4x4',modelViewMatrix:'mat4x4',normalMatrix:'mat3x3',projectionMatrix:'mat4x4',viewMatrix:'mat4x4',cameraPosition:'vec3',isOrthographic:'bool'};
export const objectUniforms=new Set(['modelMatrix','modelViewMatrix','normalMatrix']);
const builtinAttributes={position:'vec3',normal:'vec3',uv:'vec2',instanceMatrix:'mat4x4',instanceColor:'vec3'};
// Values the shader writes for the G-buffer, see docs/gpu.md.
const surfaceOutputs={gWorld:'vec3',gNormal:'vec3',gRoughness:'float',gSpecular:'vec3',gReflect:'float',gClass:'float'};
const privates={
  vertex:{gl_Position:'vec4',gl_PointSize:'float'},
  fragment:{gl_FragColor:'vec4',gl_FragCoord:'vec4',gl_FrontFacing:'bool',gl_FragDepth:'float',gl_PointCoord:'vec2',...surfaceOutputs}
};

class Stage{
  constructor(kind,tokens){
    this.kind=kind;
    this.functions=new Map();this.globals=new Map();this.helpers=new Map();
    this.uniforms=new Map();this.varyings=new Map();this.attributes=new Map();
    for(const [n,t] of Object.entries(builtinUniforms))this.globals.set(n,{storage:'uniform',type:t,name:n});
    if(kind==='vertex')for(const [n,t] of Object.entries(builtinAttributes))this.globals.set(n,{storage:'attribute',type:t,name:n});
    for(const [n,t] of Object.entries(privates[kind]))this.globals.set(n,{storage:'private',type:t,name:n});
    for(const item of new Parser(tokens).unit()){
      if(item.k==='function'){if(!this.functions.has(item.name))this.functions.set(item.name,[]);this.functions.get(item.name).push(item)}
      else this.globals.set(item.name,{...item,storage:item.storage||'private'});
    }
    for(const [name,list] of this.functions)for(const f of list){
      f.id=list.length>1?name+'_'+f.params.map(p=>short(p.type)).join('_'):safe(name)+(name==='main'?'_':'');
      f.assigned=new Set();f.calls=new Set();
      const walk=n=>{
        if(!n||typeof n!=='object')return;
        if(Array.isArray(n)){n.forEach(walk);return}
        if(n.k==='assign'||n.k==='after'){let a=n.a;while(a.a)a=a.a;f.assigned.add(a.name)}
        if(n.k==='call'){
          f.calls.add(n.name);
          const to=this.functions.get(n.name);
          if(to)n.args.forEach((arg,i)=>{if(to.some(g=>g.params[i]&&g.params[i].mode!=='in')){let a=arg;while(a.a)a=a.a;f.assigned.add(a.name)}});
          if(/^tex/.test(n.name))f.heavy=true;
        }
        if(n.k==='for')f.heavy=true;
        for(const key in n)if(key!=='k'&&typeof n[key]==='object')walk(n[key]);
      };
      walk(f.body);
    }
    // A choice between expensive values must not compute both of them.
    this.heavy=new Map();
    this.out=[];this.done=new Set();this.used=new Set();
  }
  isHeavy(name,seen=new Set()){
    if(/^tex/.test(name))return true;
    if(this.heavy.has(name))return this.heavy.get(name);
    if(seen.has(name))return false;seen.add(name);
    const list=this.functions.get(name),r=!!list&&list.some(f=>f.heavy||f.params.some(p=>p.mode!=='in')||[...f.calls].some(c=>this.isHeavy(c,seen)));
    this.heavy.set(name,r);return r;
  }
  costly(n){
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(x=>this.costly(x));
    if(n.k==='call'&&this.isHeavy(n.name)||n.k==='assign'||n.k==='after')return true;
    for(const key in n)if(key!=='k'&&typeof n[key]==='object'&&this.costly(n[key]))return true;
    return false;
  }
  fail(message){throw new Error(`GLSL ${this.kind}${this.current?' in '+this.current.name:''}: ${message}`)}
  helper(id,code){if(!this.helpers.has(id))this.helpers.set(id,code);return id}

  // Code for main() and everything it calls. The previous pass reads the
  // uniforms of the last frame, which gives moving vertices a velocity.
  entry(previous=false){
    this.previous=previous;this.out=[];this.done=new Set();
    const main=this.functions.get('main')?.[0];
    if(!main)this.fail('no main()');
    this.request(main);
    return this.out.join('\n');
  }
  id(f){return this.previous?f.id+'_last':f.id}
  request(f){
    if(this.done.has(f))return;
    this.done.add(f);
    const saved=[this.scopes,this.pre,this.current,this.temp];
    this.scopes=[new Map()];this.pre=[];this.current=f;this.temp=0;
    const params=[],head=[];
    for(const p of f.params){
      const name=safe(p.name);
      if(p.type.startsWith('sampler')){
        this.scopes[0].set(p.name,{type:p.type,code:name,sampler:name+'_s'});
        params.push(`${name}:${wgslTypes[p.type]}`,`${name}_s:${p.type==='sampler2D'?'sampler':'sampler_comparison'}`);
      }else if(p.mode!=='in'){
        this.scopes[0].set(p.name,{type:p.type,code:`(*${name})`,pointer:name});
        params.push(`${name}:ptr<function,${typeName(p.type)}>`);
      }else if(f.assigned.has(p.name)||arrayOf(p.type)){
        this.scopes[0].set(p.name,{type:p.type,code:name,local:true});
        params.push(`${name}_in:${typeName(p.type)}`);head.push(`var ${name}=${name}_in;`);
      }else{
        this.scopes[0].set(p.name,{type:p.type,code:name});
        params.push(`${name}:${typeName(p.type)}`);
      }
    }
    const body=[...head,...this.list(f.body.body)];
    const ends=s=>s&&(s.k==='return'||s.k==='block'&&ends(s.body.at(-1))||s.k==='if'&&s.no&&ends(s.yes)&&ends(s.no));
    if(f.type!=='void'&&!ends(f.body))body.push(`return ${typeName(f.type)}();`);
    this.out.push(`fn ${this.id(f)}(${params.join(',')})${f.type==='void'?'':'->'+typeName(f.type)}{\n${body.join('\n')}\n}`);
    [this.scopes,this.pre,this.current,this.temp]=saved;
  }

  lookup(name){
    for(let i=this.scopes.length-1;i>=0;i--){const v=this.scopes[i].get(name);if(v)return v}
    const g=this.globals.get(name);
    if(!g)this.fail('unknown name '+name);
    return this.global(g);
  }
  global(g){
    const {name,type}=g;
    if(g.storage==='uniform'){
      if(type.startsWith('sampler')){this.uniforms.set(name,g);return {type,code:'t_'+name,sampler:'s_'+name}}
      this.uniforms.set(name,g);
      const block=(this.previous?'last_':'now_')+(objectUniforms.has(name)?'object':'material'),a=arrayOf(type);
      if(type==='bool')return {type,code:`(${block}.${safe(name)}!=0u)`};
      return {type,code:`${block}.${safe(name)}`,padded:a&&size(a.base)<3&&!isMatrix(a.base)};
    }
    if(g.storage==='attribute'){this.attributes.set(name,g);return {type,code:'a_'+name}}
    if(g.storage==='varying'){this.varyings.set(name,g);return {type,code:'v_'+name}}
    if(!this.used.has(name)){
      this.used.add(name);
      const saved=[this.scopes,this.pre,this.current];this.scopes=[new Map()];this.pre=[];this.current={name};
      const init=g.init?this.value(g.init,type):null;
      if(this.pre.length)this.fail('the initial value of '+name+' is too complex');
      [this.scopes,this.pre,this.current]=saved;
      g.code=(g.storage==='const'?'c_':'g_')+name;g.start=init;
    }
    return {type,code:g.code,constant:g.storage==='const'};
  }
  declareGlobals(){
    return [...this.used].map(n=>this.globals.get(n)).map(g=>g.storage==='const'?`const ${g.code}:${typeName(g.type)}=${g.start};`:`var<private> ${g.code}:${typeName(g.type)};`).join('\n');
  }
  // Mutable globals start afresh in each run of main().
  resetGlobals(){return [...this.used].map(n=>this.globals.get(n)).filter(g=>g.storage==='private'&&g.start).map(g=>`${g.code}=${g.start};`).join('')}

  // -------- Statements
  scoped(work){this.scopes.push(new Map());const r=work();this.scopes.pop();return r}
  list(statements){const out=[];for(const s of statements)out.push(...this.statement(s));return out}
  body(s){return this.scoped(()=>this.list(s.k==='block'?s.body:[s]))}
  flush(){const p=this.pre;this.pre=[];return p}
  statement(s){
    switch(s.k){
      case 'block':return s.body.length?['{',...this.body(s),'}']:[];
      case 'declare':{
        const out=[];
        for(const d of s.list){
          let type=d.type,init=null;
          if(d.init){const v=this.expression(d.init);if(type.endsWith('[]'))type=v.type;if(v.type!==type)this.fail(`${d.name} is ${type}, its value is ${v.type}`);init=v.code}
          const a=arrayOf(type);if(a&&!/^\d+$/.test(a.size))type=`${a.base}[${this.constant(a.size)}]`;
          const name=safe(d.name),fixed=init!==null&&!this.current.assigned.has(d.name)&&!arrayOf(type);
          out.push(...this.flush(),fixed?`let ${name}:${typeName(type)}=${init};`:`var ${name}:${typeName(type)}${init===null?'':'='+init};`);
          // A variable declared in a loop starts at zero again in WGSL, as here.
          this.scopes.at(-1).set(d.name,{type,code:name,local:!fixed});
        }
        return out;
      }
      case 'expression':this.effect(s.e);return this.flush();
      case 'if':{
        const test=this.value(s.test,'bool'),out=[...this.flush(),`if(${test}){`,...this.body(s.yes)];
        if(s.no){
          const no=this.body(s.no);
          if(s.no.k==='if'&&no[0]?.startsWith('if('))out.push('}else '+no[0],...no.slice(1));
          else if(no.length)out.push('}else{',...no,'}');
          else out.push('}');
        }else out.push('}');
        return out;
      }
      case 'for':return this.scoped(()=>{
        const init=s.init?this.statement(s.init):[];
        const test=s.test?this.value(s.test,'bool'):'true',before=this.flush();
        if(s.step)this.effect(s.step);
        const step=this.flush(),body=this.body(s.body);
        if(init.length<2&&!before.length&&step.length<2&&!/[{}]/.test(init.join('')+step.join('')))
          return [`for(${(init[0]||';')}${test};${(step[0]||'').replace(/;$/,'')}){`,...body,'}'];
        return ['{',...init,'loop{',...before,`if(!(${test})){break;}`,...body,...step.length?['continuing{',...step,'}']:[],'}','}'];
      });
      case 'return':{
        if(!s.value)return ['return;'];
        const v=this.value(s.value,this.current.type);
        return [...this.flush(),`return ${v};`];
      }
      // The invocation ends in GLSL. In WGSL it would go on as a helper.
      case 'discard':return ['discard;',this.current.type==='void'?'return;':`return ${typeName(this.current.type)}();`];
      case 'break':return ['break;'];
      case 'continue':return ['continue;'];
    }
  }
  constant(text){
    const g=this.globals.get(text);
    if(g?.init?.k==='number')return g.init.v;
    if(/^\d+$/.test(text))return text;
    this.fail('array size '+text);
  }

  // An expression run for what it does.
  effect(e){
    if(e.k==='comma'){this.effect(e.a);this.effect(e.b);return}
    if(e.k==='assign'){this.assign(e);return}
    if(e.k==='after'){this.assign({k:'assign',op:e.op,a:e.a,b:{k:'one'}});return}
    if(e.k==='ternary'){
      const test=this.value(e.test,'bool');
      const side=x=>{const saved=this.pre;this.pre=[];this.effect(x);const r=this.pre;this.pre=saved;return r};
      this.pre.push(`if(${test}){`,...side(e.yes),'}else{',...side(e.no),'}');return;
    }
    if(e.k==='call'&&this.functions.has(e.name)){this.call(e,true);return}
    const v=this.expression(e);
    if(e.k==='call')this.pre.push(`_=${v.code};`);
  }
  place(e){
    if(e.k==='name'){const v=this.lookup(e.name);return {...v,name:e.name}}
    if(e.k==='index'){
      const a=this.place(e.a),i=this.expression(e.b);
      return {type:this.element(a.type),code:`${a.code}[${i.code}]`};
    }
    if(e.k==='member'){
      const a=this.place(e.a),names=this.swizzle(e.name);
      return names.length===1?{type:baseOf(a.type),code:`${a.code}.${names}`}:{type:vector(baseOf(a.type),names.length),code:a.code,parts:names};
    }
    this.fail('cannot assign to '+e.k);
  }
  read(place){return place.parts?{type:place.type,code:`${place.code}.${place.parts}`,atom:true}:{type:place.type,code:place.code,atom:true}}
  store(place,code){
    if(!place.parts){this.pre.push(`${place.code}=${code};`);return}
    const t=this.fresh();
    this.pre.push(`let ${t}=${code};`,...[...place.parts].map((c,i)=>`${place.code}.${c}=${t}.${'xyzw'[i]};`));
  }
  fresh(){return 'x'+(this.temp++)+'_'}
  assign(e){
    const place=this.place(e.a);
    if(e.op==='='){
      const v=this.expression(e.b);
      if(v.type!==place.type)this.fail(`assigning ${v.type} to ${place.type}`);
      this.store(place,v.code);
    }else{
      const b=e.b.k==='one'?{type:baseOf(place.type),code:baseOf(place.type)==='float'?'1.':'1',atom:true}:this.expression(e.b);
      const v=this.operate(e.op.slice(0,-1),this.read(place),b);
      if(v.type!==place.type)this.fail(`${e.op} gives ${v.type} for ${place.type}`);
      this.store(place,v.code);
    }
    return place;
  }

  // -------- Expressions: {type, code, atom}. An atom needs no parentheses.
  swizzle(name){return name.replace(/[rstp]/g,c=>({r:'x',s:'x',t:'y',p:'z'})[c]).replace(/g/g,'y').replace(/b/g,'z').replace(/[aq]/g,'w')}
  element(type){
    const a=arrayOf(type);
    if(a)return a.base;
    return isMatrix(type)?'vec'+type[5]:baseOf(type);
  }
  value(e,type){
    const v=this.expression(e);
    if(v.type!==type)this.fail(`expected ${type}, found ${v.type}: ${v.code.slice(0,90)}`);
    return v.code;
  }
  wrap(v){return v.atom?v.code:`(${v.code})`}
  // Runs an expression whose helpers must only happen on one side of a choice.
  apart(e){const saved=this.pre;this.pre=[];const v=this.expression(e),pre=this.pre;this.pre=saved;return {v,pre}}
  expression(e){
    switch(e.k){
      case 'number':{
        const v=e.v.replace(/[fF]$/,m=>/^0[xX]/.test(e.v)?m:'');
        if(/^0[xX]/.test(v)||/^\d+[uU]?$/.test(v))return {type:/[uU]$/.test(v)?'uint':'int',code:v.toLowerCase(),atom:true};
        return {type:'float',code:v.replace(/^\./,'0.').replace(/\.$/,'.0').replace(/\.(?=[eE])/,'.0'),atom:true};
      }
      case 'bool':return {type:'bool',code:e.v,atom:true};
      case 'name':{const v=this.lookup(e.name);return {...v,atom:true}}
      case 'comma':this.effect(e.a);return this.expression(e.b);
      case 'assign':{const p=this.assign(e);return this.read(p)}
      case 'after':{
        const p=this.place(e.a),t=this.fresh();
        this.pre.push(`let ${t}=${this.read(p).code};`);
        this.assign({op:e.op,a:e.a,b:{k:'one'}});
        return {type:p.type,code:t,atom:true};
      }
      case 'member':{
        const a=this.expression(e.a),names=this.swizzle(e.name);
        if(size(a.type)===1)return names.length===1?a:{type:vector(baseOf(a.type),names.length),code:`${typeName(vector(baseOf(a.type),names.length))}(${a.code})`,atom:true};
        return {type:vector(baseOf(a.type),names.length),code:`${this.wrap(a)}.${names}`,atom:true};
      }
      case 'index':{
        const a=this.expression(e.a),i=this.expression(e.b),type=this.element(a.type);
        return {type,code:`${this.wrap(a)}[${i.code}]${a.padded?'.'+'xyzw'.slice(0,size(type)):''}`,atom:true};
      }
      case 'unary':{
        const a=this.expression(e.a);
        if(e.op==='+')return a;
        return {type:a.type,code:e.op+this.wrap(a)};
      }
      case 'ternary':{
        const test=this.expression(e.test),yes=this.apart(e.yes),no=this.apart(e.no),type=yes.v.type;
        if(type!==no.v.type)this.fail(`a choice between ${type} and ${no.v.type}`);
        if(yes.pre.length||no.pre.length||isMatrix(type)||arrayOf(type)||this.costly(e.yes)||this.costly(e.no)){
          const t=this.fresh();
          this.pre.push(`var ${t}:${typeName(type)};`,`if(${test.code}){`,...yes.pre,`${t}=${yes.v.code};`,'}else{',...no.pre,`${t}=${no.v.code};`,'}');
          return {type,code:t,atom:true};
        }
        return {type,code:`select(${no.v.code},${yes.v.code},${test.code})`,atom:true};
      }
      case 'binary':{
        if(e.op==='&&'||e.op==='||'){
          const a=this.expression(e.a),b=this.apart(e.b);
          if(b.pre.length){
            const t=this.fresh();
            this.pre.push(`var ${t}=${a.code};`,`if(${e.op==='&&'?t:'!'+t}){`,...b.pre,`${t}=${b.v.code};`,'}');
            return {type:'bool',code:t,atom:true};
          }
          return {type:'bool',code:`${this.wrap(a)}${e.op}${this.wrap(b.v)}`};
        }
        const a=this.expression(e.a),b=this.expression(e.b);
        return this.operate(e.op,a,b);
      }
      case 'call':return this.call(e);
    }
    this.fail('expression '+e.k);
  }
  operate(op,a,b){
    const A=this.wrap(a),B=this.wrap(b),ta=a.type,tb=b.type;
    if(op==='^^')return {type:'bool',code:`${A}!=${B}`};
    if(op==='=='||op==='!='){
      if(ta!==tb)this.fail(`comparing ${ta} with ${tb}`);
      return size(ta)>1?{type:'bool',code:`${op==='=='?'all':'any'}(${A}${op}${B})`,atom:true}:{type:'bool',code:`${A}${op}${B}`};
    }
    if('<><=>='.includes(op)&&op!=='<<'&&op!=='>>'&&op!=='=')return {type:'bool',code:`${A}${op}${B}`};
    if(op==='<<'||op==='>>')return {type:ta,code:`${A}${op}${baseOf(tb)==='uint'?B:size(tb)>1?`vec${size(tb)}u(${b.code})`:`u32(${b.code})`}`};
    if(baseOf(ta)!==baseOf(tb))this.fail(`${ta} ${op} ${tb}: ${a.code.slice(0,60)} ${op} ${b.code.slice(0,60)}`);
    let type;
    if(isMatrix(ta)||isMatrix(tb)){
      if(op==='*'){
        if(isMatrix(ta)&&isMatrix(tb))type=`mat${tb[3]}x${ta[5]}`;
        else if(isMatrix(ta))type=size(tb)===1?ta:'vec'+ta[5];
        else type=size(ta)===1?tb:'vec'+tb[3];
      }else if(op==='/'&&size(tb)===1)return {type:ta,code:`${A}*(1./${B})`};
      else if(ta===tb)type=ta;
      else this.fail(`${ta} ${op} ${tb}`);
    }else{
      if(size(ta)>1&&size(tb)>1&&ta!==tb)this.fail(`${ta} ${op} ${tb}: ${a.code.slice(0,60)} ${op} ${b.code.slice(0,60)}`);
      type=size(ta)>=size(tb)?ta:tb;
    }
    return {type,code:`${A}${op}${B}`};
  }

  call(e,effect=false){
    const {name}=e;
    if(this.functions.has(name)){
      const args=e.args.map(a=>null),types=[];
      const list=this.functions.get(name);
      // Out parameters are places. Everything else is a value.
      const mode=i=>list.some(f=>f.params[i]?.mode!=='in'&&f.params.length===e.args.length);
      e.args.forEach((a,i)=>{const v=mode(i)?this.place(a):this.expression(a);args[i]=v;types.push(v.type)});
      const f=list.find(f=>f.params.length===types.length&&f.params.every((p,i)=>p.type===types[i]));
      if(!f)this.fail(`no ${name}(${types.join(',')})`);
      this.request(f);
      const code=[],after=[];
      f.params.forEach((p,i)=>{
        const v=args[i];
        if(p.type.startsWith('sampler')){code.push(v.code,v.sampler);return}
        if(p.mode==='in'){code.push(v.parts?this.read(v).code:v.code);return}
        if(v.pointer){code.push(v.pointer);return}
        if(v.local&&!v.parts&&v.name){code.push('&'+v.code);return}
        const t=this.fresh();
        this.pre.push(p.mode==='out'?`var ${t}:${typeName(p.type)};`:`var ${t}=${this.read(v).code};`);
        code.push('&'+t);after.push([v,t]);
      });
      const text=`${this.id(f)}(${code.join(',')})`,writes=f.params.some(p=>p.mode!=='in');
      if(effect||writes){
        const t=f.type==='void'||effect?null:this.fresh();
        this.pre.push(t?`let ${t}=${text};`:f.type==='void'?`${text};`:`_=${text};`);
        for(const [v,from] of after)this.store(v,from);
        return {type:f.type,code:t,atom:true};
      }
      return {type:f.type,code:text,atom:true};
    }
    if(arrayOf(name)||isType(name))return this.construct(name,e.args.map(a=>this.expression(a)));
    return this.builtin(name,e.args.map(a=>this.expression(a)));
  }
  convert(v,base){return baseOf(v.type)===base?v:{type:vector(base,size(v.type)),code:`${typeName(vector(base,size(v.type)))}(${v.code})`,atom:true}}
  construct(name,args){
    const a=arrayOf(name),atom=true;
    if(a){const type=`${a.base}[${args.length}]`;return {type,code:`${typeName(type)}(${args.map(v=>v.code).join(',')})`,atom}}
    const base=baseOf(name),n=size(name),w=wgslTypes[name];
    if(isMatrix(name)){
      const columns=Number(name[3]),rows=Number(name[5]);
      if(args.length===1&&size(args[0].type)===1){
        const id=this.helper('diagonal_'+name,`fn diagonal_${name}(x:f32)->${w}{return ${w}(${Array.from({length:columns},(_,c)=>`vec${rows}f(${Array.from({length:rows},(_,r)=>c===r?'x':'0.').join(',')})`).join(',')});}`);
        return {type:name,code:`${id}(${args[0].code})`,atom};
      }
      if(args.length===1&&isMatrix(args[0].type)){
        const from=args[0].type;if(from===name)return args[0];
        const fc=Number(from[3]),fr=Number(from[5]);
        const id=this.helper(`${name}_${from}`,`fn ${name}_${from}(m:${wgslTypes[from]})->${w}{return ${w}(${Array.from({length:columns},(_,c)=>`vec${rows}f(${Array.from({length:rows},(_,r)=>c<fc&&r<fr?`m[${c}][${r}]`:c===r?'1.':'0.').join(',')})`).join(',')});}`);
        return {type:name,code:`${id}(${args[0].code})`,atom};
      }
      const list=args.map(v=>this.convert(v,'float'));
      if(list.length===columns&&list.every(v=>v.type==='vec'+rows)||list.length===n&&list.every(v=>v.type==='float'))return {type:name,code:`${w}(${list.map(v=>v.code).join(',')})`,atom};
      return this.assemble(name,list,n);
    }
    if(args.length===1){
      const v=args[0],m=size(v.type);
      if(isMatrix(v.type))this.fail(`${name}(${v.type})`);
      if(v.type===name)return {...v,padded:false};
      if(n===1)return {type:name,code:`${w}(${m>1?this.wrap(v)+'.x':v.code})`,atom};
      if(m===1)return {type:name,code:`${w}(${this.convert(v,base).code})`,atom};
      if(m>n)return this.convert({type:vector(baseOf(v.type),n),code:`${this.wrap(v)}.${'xyzw'.slice(0,n)}`,atom},base);
      return {type:name,code:`${w}(${v.code})`,atom};
    }
    const list=args.map(v=>this.convert(v,base));
    let total=0;for(const v of list)total+=size(v.type);
    if(total<n)this.fail(`${name}() has ${total} components`);
    if(total>n){
      const last=list.at(-1),keep=size(last.type)-(total-n);
      if(keep<1||isMatrix(last.type))return this.assemble(name,list,n);
      list[list.length-1]={type:vector(base,keep),code:`${this.wrap(last)}.${'xyzw'.slice(0,keep)}`,atom};
    }
    return {type:name,code:`${w}(${list.map(v=>v.code).join(',')})`,atom};
  }
  // Any mix of scalars, vectors and matrices, one component after the other.
  assemble(name,list,n){
    const id=`make_${short(name)}_${list.map(v=>short(v.type)).join('_')}`,parts=[];
    list.forEach((v,i)=>{
      if(isMatrix(v.type)){for(let c=0;c<Number(v.type[3]);c++)for(let r=0;r<Number(v.type[5]);r++)parts.push(`p${i}[${c}][${r}]`)}
      else if(size(v.type)===1)parts.push('p'+i);else for(let c=0;c<size(v.type);c++)parts.push(`p${i}[${c}]`);
    });
    if(parts.length<n)this.fail(`${name}() has ${parts.length} components`);
    this.helper(id,`fn ${id}(${list.map((v,i)=>`p${i}:${typeName(v.type)}`).join(',')})->${wgslTypes[name]}{return ${wgslTypes[name]}(${parts.slice(0,n).join(',')});}`);
    return {type:name,code:`${id}(${list.map(v=>v.code).join(',')})`,atom:true};
  }
  splat(v,type){return size(v.type)===size(type)?v.code:`${typeName(type)}(${v.code})`}
  builtin(name,a){
    const atom=true,t=a[0]?.type,is=(type,code)=>({type,code,atom}),codes=()=>a.map(v=>v.code).join(',');
    const widest=()=>a.reduce((m,v)=>size(v.type)>size(m)?v.type:m,t);
    if(name==='normalize'&&t==='float')return is(t,`sign(${a[0].code})`);
    if(sameType.has(name))return is(t,`${name}(${codes()})`);
    if(name in compare)return is(vector('bool',size(t)),`(${this.wrap(a[0])}${compare[name]}${this.wrap(a[1])})`);
    switch(name){
      case 'inversesqrt':return is(t,`inverseSqrt(${codes()})`);
      case 'round':case 'roundEven':return is(t,`round(${codes()})`);
      case 'atan':return a.length===1?is(t,`atan(${codes()})`):is(t,`atan2(${codes()})`);
      case 'pow':{const w=widest();return is(w,`pow(${this.splat(a[0],w)},${this.splat(a[1],w)})`)}
      case 'min':case 'max':{const w=widest();return is(w,`${name}(${this.splat(a[0],w)},${this.splat(a[1],w)})`)}
      case 'clamp':return is(t,`clamp(${a[0].code},${this.splat(a[1],t)},${this.splat(a[2],t)})`);
      case 'mix':
        if(baseOf(a[2].type)==='bool')return is(t,`select(${codes()})`);
        return is(t,`mix(${codes()})`);
      case 'step':{const w=a[1].type;return is(w,`step(${this.splat(a[0],w)},${a[1].code})`)}
      case 'smoothstep':{
        // Reversed edges are common here, and WGSL rejects constant ones.
        const w=a[2].type,id=this.helper('smooth_'+short(w),`fn smooth_${short(w)}(a:${typeName(w)},b:${typeName(w)},x:${typeName(w)})->${typeName(w)}{let t=saturate((x-a)/(b-a));return t*t*(3.-2.*t);}`);
        return is(w,`${id}(${this.splat(a[0],w)},${this.splat(a[1],w)},${a[2].code})`);
      }
      case 'mod':{
        const id=this.helper('mod_'+short(t),`fn mod_${short(t)}(x:${typeName(t)},y:${typeName(t)})->${typeName(t)}{return x-y*floor(x/y);}`);
        return is(t,`${id}(${a[0].code},${this.splat(a[1],t)})`);
      }
      case 'length':return is('float',t==='float'?`abs(${codes()})`:`length(${codes()})`);
      case 'distance':return is('float',`distance(${codes()})`);
      case 'dot':return t==='float'?{type:t,code:`${this.wrap(a[0])}*${this.wrap(a[1])}`}:is('float',`dot(${codes()})`);
      case 'cross':return is('vec3',`cross(${codes()})`);
      case 'reflect':case 'refract':return is(t,`${name}(${codes()})`);
      case 'faceforward':return is(t,`faceForward(${codes()})`);
      case 'any':case 'all':return is('bool',`${name}(${codes()})`);
      case 'not':return {type:t,code:`!${this.wrap(a[0])}`};
      case 'determinant':return is('float',`determinant(${codes()})`);
      case 'transpose':return is(`mat${t[5]}x${t[3]}`,`transpose(${codes()})`);
      case 'outerProduct':{
        const c=size(a[1].type),r=size(t),type=`mat${c}x${r}`;
        const id=this.helper('outer_'+type,`fn outer_${type}(a:vec${r}f,b:vec${c}f)->${type}f{return ${type}f(${Array.from({length:c},(_,i)=>`a*b[${i}]`).join(',')});}`);
        return is(type,`${id}(${codes()})`);
      }
      case 'matrixCompMult':{
        const id=this.helper('product_'+t,`fn product_${t}(a:${typeName(t)},b:${typeName(t)})->${typeName(t)}{return ${typeName(t)}(${Array.from({length:Number(t[3])},(_,i)=>`a[${i}]*b[${i}]`).join(',')});}`);
        return is(t,`${id}(${codes()})`);
      }
      case 'inverse':this.helper('inverse_'+t,inverses[t]);return is(t,`inverse_${t}(${codes()})`);
      case 'isnan':return is(vector('bool',size(t)),`(${this.wrap(a[0])}!=${this.wrap(a[0])})`);
      case 'isinf':return is(vector('bool',size(t)),`(abs(${a[0].code})>${this.splat({type:'float',code:'3.4e38'},t)})`);
      case 'floatBitsToInt':case 'floatBitsToUint':case 'intBitsToFloat':case 'uintBitsToFloat':{
        const type=vector({floatBitsToInt:'int',floatBitsToUint:'uint'}[name]||'float',size(t));
        return is(type,`bitcast<${typeName(type)}>(${codes()})`);
      }
      case 'dFdx':return is(t,`dpdx(${codes()})`);
      case 'dFdy':return {type:t,code:`dpdy(${codes()})*now_material.moment.z`};
      case 'fwidth':return is(t,`fwidth(${codes()})`);
      case 'texture':case 'texture2D':{
        const [map,uv,bias]=a;
        if(map.type==='sampler2DShadow')return is('float',`textureSampleCompareLevel(${map.code},${map.sampler},${this.wrap(uv)}.xy,${this.wrap(uv)}.z)`);
        if(this.kind==='vertex')return is('vec4',`textureSampleLevel(${map.code},${map.sampler},${uv.code},0.)`);
        return is('vec4',bias?`textureSampleBias(${map.code},${map.sampler},${uv.code},${bias.code})`:`textureSample(${map.code},${map.sampler},${uv.code})`);
      }
      case 'textureLod':case 'texture2DLodEXT':
        if(t==='sampler2DShadow')return is('float',`textureSampleCompareLevel(${a[0].code},${a[0].sampler},${this.wrap(a[1])}.xy,${this.wrap(a[1])}.z)`);
        return is('vec4',`textureSampleLevel(${a[0].code},${a[0].sampler},${a[1].code},${a[2].code})`);
      case 'textureGrad':return is('vec4',`textureSampleGrad(${a[0].code},${a[0].sampler},${a.slice(1).map(v=>v.code).join(',')})`);
      case 'texelFetch':return is('vec4',`textureLoad(${a[0].code},${a[1].code},${a[2].code})`);
      case 'textureSize':return is('ivec2',`vec2i(textureDimensions(${a[0].code},${a[1].code}))`);
    }
    this.fail('unknown function '+name+'('+a.map(v=>v.type)+')');
  }
}
const inverses={
  mat2x2:'fn inverse_mat2x2(m:mat2x2f)->mat2x2f{return mat2x2f(m[1][1],-m[0][1],-m[1][0],m[0][0])*(1./determinant(m));}',
  mat3x3:'fn inverse_mat3x3(m:mat3x3f)->mat3x3f{let a=cross(m[1],m[2]);let b=cross(m[2],m[0]);let c=cross(m[0],m[1]);return transpose(mat3x3f(a,b,c))*(1./dot(m[0],a));}',
  mat4x4:`fn inverse_mat4x4(m:mat4x4f)->mat4x4f{
let a=m[0].xyz;let b=m[1].xyz;let c=m[2].xyz;let d=m[3].xyz;
let x=m[0].w;let y=m[1].w;let z=m[2].w;let w=m[3].w;
var s=cross(a,b);var t=cross(c,d);var u=a*y-b*x;var v=c*w-d*z;
let k=1./(dot(s,v)+dot(t,u));s*=k;t*=k;u*=k;v*=k;
let r0=cross(b,v)+t*y;let r1=cross(v,a)-t*x;let r2=cross(d,u)+s*w;let r3=cross(u,c)-s*z;
return mat4x4f(vec4f(r0.x,r1.x,r2.x,r3.x),vec4f(r0.y,r1.y,r2.y,r3.y),vec4f(r0.z,r1.z,r2.z,r3.z),vec4f(-dot(b,t),dot(a,t),-dot(d,s),dot(c,s)));}`
};

// ---------------------------------------------------------------- Both stages

// Offsets of the uniforms in a block, by the rules of WGSL uniform buffers.
function layout(list){
  let at=0;const fields=[];
  for(const {name,type} of list){
    const a=arrayOf(type),base=a?a.base:type,n=a?Number(a.size):1;
    let align,bytes,stride=0;
    if(isMatrix(base)){const c=Number(base[3]),column=Number(base[5])===2?8:16;align=a?16:column;stride=c*column;bytes=stride*n}
    else if(a){align=16;stride=16;bytes=16*n}
    else{const s=size(base);align=s===1?4:s===2?8:16;bytes=4*s}
    at=Math.ceil(at/align)*align;
    fields.push({name,type:base,count:a?n:0,offset:at/4,stride:stride/4,size:size(base)});
    at+=bytes;
  }
  return {fields,bytes:Math.max(16,Math.ceil(at/16)*16)};
}
const memberType=type=>{
  if(type==='bool')return 'u32';
  const a=arrayOf(type);if(!a)return typeName(type);
  if(isMatrix(a.base)||size(a.base)>2)return `array<${typeName(a.base)},${a.size}>`;
  return `array<vec4<${{float:'f32',int:'i32',uint:'u32'}[baseOf(a.base)]}>,${a.size}>`;
};

// Compile pure material functions for reuse at secondary ray hits. These
// functions receive their inputs as arguments and need no graphics bindings.
export function shaderFunctions(source){
  const stage=new Stage('fragment',preprocess(source,{}));
  for(const group of stage.functions.values())for(const fn of group)stage.request(fn);
  if(stage.uniforms.size||stage.used.size)throw Error('Expected self-contained shader functions');
  return [...stage.helpers.values(),...stage.out].join('\n');
}

// options:
//   points      gl_PointSize becomes a quad for each instance
//   velocity    write the motion since the last frame
//   surface     write the G-buffer, see docs/gpu.md
//   cutout      turn alpha into a dithered edge
//   depthOnly   no colour
//   flat        the target has no depth
//   palette     'add' or 'mix': the target is linear, but colours that skip
//               finish() are square roots of it. Two overlapping lights add up
//               to more than their sum there, which 'add' makes up for.
//   integers    Set of attributes that hold unscaled integers
//   sizes       array sizes the material gives, {name:count}
export function translate({vertex,fragment,defines={},points=false,velocity=false,surface=false,cutout=false,depthOnly=false,flat=false,palette='',integers={}}){
  const vs=new Stage('vertex',preprocess(vertex,defines)),fs=new Stage('fragment',preprocess(fragment,defines));
  const fragmentCode=fs.entry(),now=vs.entry(),last=velocity?vs.entry(true):'';
  const varyings=[...fs.varyings.values()];
  for(const v of varyings)if(!vs.globals.has(v.name))throw new Error('GLSL: varying '+v.name+' has no value');
  // Main may write a varying that the fragment stage ignores.
  const written=[...vs.varyings.values()];
  const all=new Map([...vs.uniforms,...fs.uniforms]);
  const values=[...all.values()].filter(u=>!u.type.startsWith('sampler')).map(u=>({name:u.name,type:resolve(u.type,vs,fs)}));
  // A full-screen quad that finds its own surface moves with that surface.
  const places=surface&&fs.globals.get('gWorld').code!==undefined;
  if(places)for(const name of ['screenNow','screenLast'])values.push({name,type:'mat4x4'});
  const material=layout([{name:'screen',type:'vec4'},{name:'moment',type:'vec4'},...values.filter(u=>!objectUniforms.has(u.name))]);
  // One layout for all programs, so that a pass can share the object's block.
  const object=layout([...objectUniforms].map(name=>({name,type:builtinUniforms[name]})));
  const textures=[...all.values()].filter(u=>u.type.startsWith('sampler')).map((u,i)=>({name:u.name,shadow:u.type==='sampler2DShadow',binding:2+2*i,vertex:vs.uniforms.has(u.name),fragment:fs.uniforms.has(u.name)}));
  const typeOf=Object.fromEntries(values.map(v=>[v.name,v.type]));typeOf.screen=typeOf.moment='vec4';for(const n of objectUniforms)typeOf[n]=builtinUniforms[n];
  const struct=(name,block)=>`struct ${name}{${block.fields.map(f=>`${safe(f.name)}:${memberType(typeOf[f.name])}`).join(',')}}`;
  const blocks=stage=>[
    struct('Material',material),struct('Object',object),
    '@group(0) @binding(0) var<uniform> now_material:Material;',
    velocity&&stage===vs?'@group(0) @binding(1) var<uniform> last_material:Material;':'',
    '@group(1) @binding(0) var<uniform> now_object:Object;',
    velocity&&stage===vs?'@group(1) @binding(1) var<uniform> last_object:Object;':'',
    ...textures.filter(t=>stage.uniforms.has(t.name)).map(t=>`@group(0) @binding(${t.binding}) var t_${t.name}:${t.shadow?'texture_depth_2d':'texture_2d<f32>'};@group(0) @binding(${t.binding+1}) var s_${t.name}:${t.shadow?'sampler_comparison':'sampler'};`)
  ].join('\n');
  const attributes=[];let location=0;
  for(const a of vs.attributes.values()){attributes.push({name:a.name,type:a.type,location,columns:isMatrix(a.type)?Number(a.type[3]):1});location+=isMatrix(a.type)?Number(a.type[3]):1}

  // Vertex stage
  const inputs=[],load=[];
  for(const a of attributes){
    const integer=integers[a.name];
    if(a.columns>1){
      for(let c=0;c<a.columns;c++)inputs.push(`@location(${a.location+c}) ${a.name}_${c}:vec${a.type[5]}f`);
      load.push(`a_${a.name}=${typeName(a.type)}(${Array.from({length:a.columns},(_,c)=>`in.${a.name}_${c}`).join(',')});`);
    }else if(integer){
      inputs.push(`@location(${a.location}) ${safe(a.name)}:${typeName(vector(integer,size(a.type)))}`);
      load.push(`a_${a.name}=${typeName(a.type)}(in.${safe(a.name)});`);
    }else{
      inputs.push(`@location(${a.location}) ${safe(a.name)}:${typeName(a.type)}`);
      load.push(`a_${a.name}=in.${safe(a.name)};`);
    }
  }
  if(points)inputs.push('@builtin(vertex_index) corner:u32');
  const links=varyings.map((v,i)=>({name:v.name,type:v.type,location:i}));let next=links.length;
  const extra=[];
  if(points)extra.push(`@location(${next++}) at_point:vec2f`);
  if(velocity)extra.push(`@location(${next++}) clip_now:vec3f`,`@location(${next++}) clip_last:vec3f`);
  const link=`struct Link{@builtin(position) at_:vec4f${links.map(v=>`,@location(${v.location}) ${safe(v.name)}:${typeName(v.type)}`).join('')}${extra.map(x=>','+x).join('')}}`;
  const common='diagnostic(off,derivative_uniformity);';
  vs.used.add('gl_Position');vs.globals.get('gl_Position').code='g_gl_Position';
  const vertexCode=[common,blocks(vs),link,
    `struct In{${inputs.join(',')}}`,
    vs.declareGlobals(),
    ...written.map(v=>`var<private> v_${v.name}:${typeName(v.type)};`),
    ...varyings.filter(v=>!vs.varyings.has(v.name)).map(v=>`var<private> v_${v.name}:${typeName(v.type)};`),
    ...attributes.map(a=>`var<private> a_${a.name}:${typeName(a.type)};`),
    ...vs.helpers.values(),now,last,
    `@vertex fn vs(${inputs.length?'in:In':''})->Link{`,...load,
    velocity?`${vs.resetGlobals()}main__last();let clip_last=g_gl_Position;`:'',
    `${vs.resetGlobals()}main_();var clip=g_gl_Position;`,
    velocity?'let clip_now=clip.xyw;':'',
    points?`let corner=vec2f(f32(in.corner&1u),f32(in.corner>>1u));
let radius=max(1.,${vs.used.has('gl_PointSize')?'g_gl_PointSize':'1.'})/now_material.screen.zw;
clip=vec4f(clip.xy+(corner*2.-1.)*radius*clip.w,clip.zw);`:'',
    'clip=vec4f((clip.xy+now_material.screen.xy*clip.w)*vec2f(1.,-now_material.moment.z),(clip.z+clip.w)*.5,clip.w);',
    `return Link(clip${links.map(v=>',v_'+v.name).join('')}${points?',vec2f(corner.x,1.-corner.y)':''}${velocity?',clip_now,clip_last.xyw':''});}`
  ].filter(Boolean).join('\n');

  // Fragment stage
  const uses=n=>fs.used.has(n)||fs.globals.get(n).code!==undefined;
  const code=n=>fs.globals.get(n).code;
  const finished=(fs.functions.get('finish')||[]).some(f=>fs.done.has(f));
  const depth=uses('gl_FragDepth')&&!flat,outputs=[],writes=[];
  if(!depthOnly){outputs.push('@location(0) color:vec4f');writes.push(uses('gl_FragColor')?code('gl_FragColor'):'vec4f(0.)')}
  if(surface){
    const get=(n,d)=>uses(n)?code(n):d;
    outputs.push('@location(1) normal:vec4f','@location(2) specular:vec4f','@location(3) velocity:vec2f');
    writes.push(uses('gNormal')?`vec4f(pack_normal(${code('gNormal')}),${get('gRoughness','1.')},${get('gClass','1.')}/3.)`:'vec4f(.5,.5,1.,0.)',
      `vec4f(${get('gSpecular','vec3f(.04)')},${get('gReflect','0.')})`,
      places?`place_motion(${code('gWorld')})`:velocity?'(link.clip_now.xy/link.clip_now.z-link.clip_last.xy/max(link.clip_last.z,.0001))*vec2f(.5,-.5)':'vec2f(0.)');
  }
  if(depth){outputs.push('@builtin(frag_depth) depth:f32');writes.push(code('gl_FragDepth'))}
  const start=[
    uses('gl_FragCoord')?`${code('gl_FragCoord')}=vec4f(link.at_.x,select(now_material.screen.w-link.at_.y,link.at_.y,now_material.moment.z>0.),link.at_.zw);`:'',
    uses('gl_FrontFacing')?`${code('gl_FrontFacing')}=facing;`:'',
    uses('gl_PointCoord')?`${code('gl_PointCoord')}=${points?'link.at_point':'vec2f(.5)'};`:'',
    uses('gl_FragDepth')?`${code('gl_FragDepth')}=link.at_.z;`:'',
    ...links.map(v=>`v_${v.name}=link.${safe(v.name)};`)
  ].join('');
  const fragmentText=[common,blocks(fs),link,
    outputs.length?`struct Out{${outputs.join(',')}}`:'',
    fs.declareGlobals(),
    ...varyings.map(v=>`var<private> v_${v.name}:${typeName(v.type)};`),
    ...fs.helpers.values(),fragmentCode,
    surface?`fn pack_normal(v:vec3f)->vec2f{let n=v/max(1e-6,abs(v.x)+abs(v.y)+abs(v.z));let q=select(n.xy,(1.-abs(n.yx))*select(vec2f(-1.),vec2f(1.),n.xy>=vec2f(0.)),n.z<0.);return q*.5+.5;}`:'',
    places?'fn place_motion(p:vec3f)->vec2f{let a=now_material.screenNow*vec4f(p,1.);let b=now_material.screenLast*vec4f(p,1.);return select(vec2f(0.),(a.xy/a.w-b.xy/b.w)*vec2f(.5,-.5),a.w>0.&&b.w>0.);}':'',
    `@fragment fn fs(link:Link${uses('gl_FrontFacing')?',@builtin(front_facing) facing:bool':''})${outputs.length?'->Out':''}{`,
    start,fs.resetGlobals(),'main_();',
    palette&&uses('gl_FragColor')&&!finished?`{let c=clamp(${code('gl_FragColor')}.xyz,vec3f(0.),vec3f(4.));${code('gl_FragColor')}=vec4f(c*${palette==='add'?'(c+.36)':'c'},${code('gl_FragColor')}.w);}`:'',
    cutout&&uses('gl_FragColor')?`let grain=fract(52.9829189*fract(dot(floor(link.at_.xy)+5.588238*now_material.moment.x,vec2f(.06711056,.00583715))));
if(${code('gl_FragColor')}.a<=grain*.998+.001){discard;}
${code('gl_FragColor')}.a=1.;`:'',
    outputs.length?`return Out(${writes.join(',')});`:'','}'
  ].filter(Boolean).join('\n');
  return {
    vertex:vertexCode,fragment:fragmentText,material,object,textures,attributes,
    writesDepth:depth,discards:/\bdiscard;/.test(fragmentText),
    surface:surface&&uses('gNormal'),
    vertexUniforms:[...vs.uniforms.keys()]
  };
}
function resolve(type,...stages){
  const a=arrayOf(type);if(!a||/^\d+$/.test(a.size))return type;
  for(const s of stages){const g=s.globals.get(a.size);if(g?.init?.k==='number')return `${a.base}[${g.init.v}]`}
  throw new Error('GLSL: array size '+a.size);
}
