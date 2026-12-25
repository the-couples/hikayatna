/* ---------- the Ludo table in real 3D (Hassan, 2026-12-25: "more 3D, better graphics, show where the pressed piece will go") ----------
   build.py puts this file inside ludo.js (at its ludo3d.js mark). A small WebGL2 renderer of our own, no library: one light with soft shadows,
   reflections of a drawn studio, wood, velvet, enamel, gold. Units = squares, the middle of the board is 0,0; x to the right, z towards me, y up.
   It draws only while something moves (kick) and stands still otherwise: no battery is used by a board that waits.
   Phones without WebGL2 get the same game from above, drawn flat (flat()). ludo.js says what happens, this file only shows it. */
const L3=(()=>{
 const TH=.15,YF=.12,TF=-.4,DS=1.72,PI=Math.PI,LT=(l=>l.map(v=>v/Math.hypot(...l)))([-.5,1,.02]);
 const COL={hassan:['#ff9d0a','#ffc65c','#b86000'],leen:['#ff4b86','#ff9dbf','#b0104c']},hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255);
 /* matrices by column, quaternions x y z w */
 const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nrm=v=>{const l=Math.hypot(v[0],v[1],v[2])||1;return[v[0]/l,v[1]/l,v[2]/l]},crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const look=(e,t,u)=>{const z=nrm([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),x=nrm(crs(u,z)),y=crs(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])};
 const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
 const qa=(x,y,z,an)=>{const l=Math.hypot(x,y,z)||1,s=Math.sin(an/2)/l;return[x*s,y*s,z*s,Math.cos(an/2)]};
 const ql=(a,b,k)=>{const s=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-1:1,r=a.map((v,i)=>v*(1-k)+b[i]*s*k),l=Math.hypot(...r)||1;return r.map(v=>v/l)};
 const trs=(x,y,z,q,sx,sy,sz)=>{const[a,b,c,d]=q;return new Float32Array([(1-2*(b*b+c*c))*sx,2*(a*b+c*d)*sx,2*(a*c-b*d)*sx,0,2*(a*b-c*d)*sy,(1-2*(a*a+c*c))*sy,2*(b*c+a*d)*sy,0,2*(a*c+b*d)*sz,2*(b*c-a*d)*sz,(1-2*(a*a+b*b))*sz,0,x,y,z,1])};
 const I4=[0,0,0,1],clamp=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,k)=>a+(b-a)*k,eo=k=>1-Math.pow(1-k,3),eio=k=>k<.5?4*k*k*k:1-Math.pow(2-2*k,3)/2;

 /* ---------- shapes. A vertex: place 3, normal 3, colour 3, material 1
    materials: 0 painted wood, 1 enamel, 2 gold, 3 walnut, 4 velvet, 5 the die, 6 a piece (colour from the uniform), 7 the players' pictures, 9 the table's shadow */
 const mk=()=>({v:[],i:[]}),vx=(m,p,n,c,k)=>{m.v.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],k);return m.v.length/10-1};
 /* a profile [[outwards, up], ...] led once around a rounded rectangle; half sizes 0 = turned on a lathe. cap = colour and material of the floor that closes it */
 function sweep(m,cx,cz,hx,hz,r,seg,pr,c,k,cap){const D=[];for(let t=0;t<4;t++)for(let s=0;s<=seg;s++){const a=(t+s/seg)*PI/2;D.push([(t===0||t===3?1:-1)*(hx-r),(t<2?1:-1)*(hz-r),Math.cos(a),Math.sin(a)])}
  const N=pr.slice(1).map((p,j)=>{const a=p[0]-pr[j][0],b=p[1]-pr[j][1],l=Math.hypot(a,b)||1;return[b/l,-a/l]}),n=D.length,avg=(a,b)=>{if(!a||!b||a[0]*b[0]+a[1]*b[1]<.5)return null;const l=Math.hypot(a[0]+b[0],a[1]+b[1]);return[(a[0]+b[0])/l,(a[1]+b[1])/l]};
  const ring=(p,w)=>D.map(d=>vx(m,[cx+d[0]+(r+p[0])*d[2],p[1],cz+d[1]+(r+p[0])*d[3]],[d[2]*w[0],w[1],d[3]*w[0]],p[2]||c,p[3]==null?k:p[3]));
  N.forEach((w,j)=>{const a=ring([pr[j][0],pr[j][1],pr[j][2],pr[j][3]],avg(N[j-1],w)||w),b=ring([pr[j+1][0],pr[j+1][1],pr[j][2],pr[j][3]],avg(w,N[j+1])||w);for(let s=0;s<n;s++){const u=(s+1)%n;m.i.push(a[s],b[s],b[u],a[s],b[u],a[u])}});
  if(cap){const p=pr[pr.length-1],b=ring([p[0],p[1],cap[1],cap[2]],[0,1]),o=vx(m,[cx,p[1],cz],[0,1,0],cap[0],cap[2]);for(let s=0;s<n;s++)m.i.push(o,b[s],b[(s+1)%n])}}
 const arc=(x,y,r,a,b,n)=>{const o=[];for(let i=0;i<=n;i++){const t=(a+(b-a)*i/n)*PI/180;o.push([x+r*Math.cos(t),y+r*Math.sin(t)])}return o};
 /* a box with round edges */
 function rbox(m,cx,cy,cz,w,h,d,r,s,c,k,open){const H=[w/2,h/2,d/2],ax=j=>{const o=[];for(let i=s;i>=0;i--)o.push(-(H[j]-r)-r*Math.tan(PI/4*i/s));for(let i=0;i<=s;i++)o.push(H[j]-r+r*Math.tan(PI/4*i/s));return o},n=2*s+2;
  for(let a=0;a<3;a++)for(const g of[1,-1]){if(open&&a===1&&g<0)continue;const u=(a+1)%3,v=(a+2)%3,U=ax(u),V=ax(v),b=m.v.length/10;
   for(const y of V)for(const x of U){const p=[0,0,0],q=[0,0,0];p[a]=g*H[a];p[u]=x;p[v]=y;for(let j=0;j<3;j++)q[j]=clamp(p[j],-(H[j]-r),H[j]-r);const e=nrm([p[0]-q[0],p[1]-q[1],p[2]-q[2]]);vx(m,[cx+q[0]+e[0]*r,cy+q[1]+e[1]*r,cz+q[2]+e[2]*r],e,c,k)}
   for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){const o=b+y*n+x;m.i.push(o,o+1,o+n+1,o,o+n+1,o+n)}}}
 /* any surface f(u,v), normals from its neighbours */
 function grid(m,nu,nv,f,c,k){const b=m.v.length/10,e=.004;for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=i/nu,v=clamp(j/nv,.001,.999),p=f(u,v),a=f(u+e,v),d=f(u,v+(v>.5?-e:e)),g=v>.5?-1:1;let n=crs([a[0]-p[0],a[1]-p[1],a[2]-p[2]],[(d[0]-p[0])*g,(d[1]-p[1])*g,(d[2]-p[2])*g]);n=nrm(n);if(j===0)n=[0,1,0];vx(m,p,n,c,k)}
  const w=nu+1;for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const o=b+j*w+i;m.i.push(o,o+1,o+w+1,o,o+w+1,o+w)}}
 const hrt=t=>{const a=t*2*PI;return[16*Math.pow(Math.sin(a),3)/17,-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/17-.1]};
 const heart=(m,x,y,z,s,h,c,k,tilt)=>grid(m,40,7,(u,v)=>{const o=hrt(u),r=Math.sin(v*PI/2),e=Math.pow(Math.cos(v*PI/2),.75)*h,X=o[0]*s*r,Z=o[1]*s*r,ct=Math.cos(tilt||0),st=Math.sin(tilt||0);return[x+X,y+e*ct-Z*st,z+Z*ct+e*st]},c,k);
 function prism(m,P,y0,y1,b,c,k){const n=P.length,cx=P.reduce((s,p)=>s+p[0],0)/n,cz=P.reduce((s,p)=>s+p[1],0)/n,I=P.map(p=>{const dx=cx-p[0],dz=cz-p[1],l=Math.hypot(dx,dz);return[p[0]+dx/l*b*2,p[1]+dz/l*b*2]});
  const q=(a,b2,d,e)=>{const N=nrm(crs([b2[0]-a[0],b2[1]-a[1],b2[2]-a[2]],[d[0]-a[0],d[1]-a[1],d[2]-a[2]])),s=N[1]<-.01||((N[0]*(a[0]-cx)+N[2]*(a[2]-cz))<0&&N[1]<.5)?-1:1,w=N.map(t=>t*s),i=[a,b2,d,e].map(p=>vx(m,p,w,c,k));m.i.push(i[0],i[1],i[2],i[0],i[2],i[3])};
  P.forEach((p,i)=>{const r=P[(i+1)%n],s=I[i],t=I[(i+1)%n];q([p[0],y0,p[1]],[r[0],y0,r[1]],[r[0],y1-b,r[1]],[p[0],y1-b,p[1]]);q([p[0],y1-b,p[1]],[r[0],y1-b,r[1]],[t[0],y1,t[1]],[s[0],y1,s[1]])});
  const o=vx(m,[cx,y1,cz],[0,1,0],c,k),R=I.map(p=>vx(m,[p[0],y1,p[1]],[0,1,0],c,k));R.forEach((a,i)=>m.i.push(o,a,R[(i+1)%n]))}

 /* ---------- the board. mine = the role that sits at the bottom ---------- */
 const GOLD=hex('#ffcf73'),IV=hex('#fff6e4');
 function board(mine,his){const m=mk(),M=COL[mine],O=COL[his],W=hex('#6d3a1e'),shade=(c,k)=>c.map(v=>clamp(v*k,0,1));
  /* frame, a gold line in it, the dark ground between the squares */
  sweep(m,0,0,8.22,8.22,1.05,8,[[-.1,-1.05],[0,-.95],...arc(-.2,.16,.2,0,90,5),...arc(-.54,.28,.08,90,180,3),[-.62,-.1]],W,3);
  sweep(m,0,0,8.22,8.22,1.05,8,[[-.27,.34],[-.285,.375],[-.385,.375],[-.4,.34]],GOLD,2);
  const fl=(x0,z0,x1,z1)=>{const i=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(p=>vx(m,[p[0],.0,p[1]],[0,1,0],hex('#4a2a14'),0));m.i.push(i[0],i[1],i[2],i[0],i[2],i[3])};fl(-1.5,-7.6,1.5,7.6);fl(-7.6,-1.5,-1.5,1.5);fl(1.5,-1.5,7.6,1.5);
  const tile=(r,c,f)=>rbox(m,c-7,TH/2-.05,r-7,.93,TH+.1,.93,.065,2,f,1,true);
  LUT.forEach(([r,c],i)=>tile(r,c,i===0?hex(M[0]):i===26?hex(O[0]):IV));for(let k=0;k<5;k++){tile(13-k,7,hex(M[0]));tile(1+k,7,hex(O[0]))}
  for(const s of[-1,1]){rbox(m,s*4,TH/2-.05,0,4.93,TH+.1,.93,.065,2,hex('#27449f'),1,true);for(let k=0;k<5;k++)heart(m,s*(2+k),TH-.005,0,.17,.045,GOLD,2)}
  LU.SAFE.forEach(i=>{const[r,c]=LUT[i],s=i===0||i===26;heart(m,c-7,TH-.005,r-7,.3,.06,s?hex('#ffffff'):hex('#ff7d9c'),1)});
  /* yards: an enamel basin with four nests and the player's picture in the middle */
  const yard=(x,z,C)=>{const f=hex(C[0]);sweep(m,x,z,2.93,2.93,.6,7,[[0,-.05],...arc(-.1,.24,.1,0,90,4),...arc(-.4,.26,.08,90,180,3),[-.48,YF]],f,1,[shade(hex('#fff3dc'),1),shade(hex('#ffe2b4'),.86),0]);
   sweep(m,x,z,0,0,0,9,[[1.2,YF],[1.2,YF+.05],[1.15,YF+.09],[1.08,YF+.09],[1.04,YF+.05]],GOLD,2,[[1,1,1],[1,1,1],7]);
   for(const a of[-1,1])for(const b of[-1,1])sweep(m,x+a*1.42,z+b*1.42,0,0,0,7,[[.6,YF],[.59,YF+.035],[.55,YF+.05],[.51,YF+.035],[.5,YF+.004]],f,1,[shade(f,.8),shade(f,.62),0])};
  yard(-4.5,4.5,M);yard(4.5,-4.5,O);
  /* dice trays: a gold lip, velvet below */
  for(const s of[1,-1])sweep(m,s*4.5,s*4.5,2.93,2.93,.6,7,[[0,-.05,hex('#1d3486'),1],...arc(-.1,.24,.1,0,90,4).map(p=>[...p,hex('#1d3486'),1]),[-.2,.34,GOLD,2],[-.23,.375,GOLD,2],[-.32,.375,GOLD,2],[-.36,.34,hex('#1a2c74'),1],[-.4,TF+.1,hex('#1a2c74'),1],[-.46,TF]],hex('#22409f'),1,[hex('#2b50bd'),hex('#12235f'),4]);
  /* home: four sides and a heart on a gold foot */
  const T=[[[-1.5,1.5],[1.5,1.5],[0,0],M[0]],[[1.5,-1.5],[-1.5,-1.5],[0,0],O[0]],[[-1.5,-1.5],[-1.5,1.5],[0,0],'#2c4ba6'],[[1.5,1.5],[1.5,-1.5],[0,0],'#2c4ba6']];
  T.forEach(([a,b,c,f])=>{const g=(p,q,r)=>{const x=(p[0]+q[0]+r[0])/3,z=(p[1]+q[1]+r[1])/3,l=Math.hypot(p[0]-x,p[1]-z);return[p[0]+(x-p[0])/l*.09,p[1]+(z-p[1])/l*.09]};prism(m,[g(a,b,c),g(b,c,a),g(c,a,b)],-.05,TH,.03,hex(f),1)});
  sweep(m,0,0,0,0,0,10,[[.62,.1],[.62,.2],[.57,.25],[.5,.25],[.46,.22]],GOLD,2,[hex('#fff3dc'),hex('#e9cfa0'),1]);heart(m,0,.27,.02,.4,.22,hex('#f0245f'),6.5,.22);
  /* the table under it only takes the shadow */
  const g=[[-40,-40],[40,-40],[40,40],[-40,40]].map(p=>vx(m,[p[0],-1.05,p[1]],[0,1,0],[0,0,0],9));m.i.push(g[0],g[1],g[2],g[0],g[2],g[3]);return m}
 function pawn(){const m=mk(),G=2,w=[1,1,1],cv=[];for(let i=0;i<=9;i++){const t=i/9;cv.push([.325-.16*Math.pow(t,.6),.23+.46*t])}
  sweep(m,0,0,0,0,0,9,[[.38,0,IV,1],...arc(.4,.045,.045,-80,80,4).map(p=>[...p,IV,1]),[.4,.09,w,6],...arc(.365,.14,.05,-60,80,4),...arc(.33,.21,.03,60,20,1),...cv,[.165,.69,GOLD,G],...arc(.215,.745,.055,-80,80,5).map(p=>[...p,GOLD,G]),[.17,.8,w,6],...arc(0,1.06,.325,-58,90,16)],w,6);return m}
 const die=()=>{const m=mk();rbox(m,0,0,0,1,1,1,.17,5,[1,1,1],5);return m},ball=()=>{const m=mk();sweep(m,0,0,0,0,0,4,arc(0,0,1,-90,90,8),[1,1,1],6);return m};

 /* ---------- shaders ---------- */
 const VS=`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in float m;
uniform mat4 V,M,S;out vec3 wp,wn,vc,op;out vec3 sp;flat out float vm;
void main(){vec4 w=M*vec4(p,1.);wp=w.xyz;wn=mat3(M)*n;vc=c;vm=m;op=p;sp=(S*vec4(wp+normalize(wn)*.06,1.)).xyz*.5+.5-vec3(0,0,.0016);gl_Position=V*w;}`;
 const FS=`#version 300 es
precision highp float;precision highp sampler2D;
in vec3 wp,wn,vc,op,sp;flat in float vm;out vec4 o;
uniform vec3 E,L,T;uniform float al,px,li;uniform sampler2D Z;uniform sampler2D A;uniform vec4 O[9];
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float bx(vec2 u,vec2 s,float e){vec2 d=smoothstep(s+e,s-e,abs(u));return d.x*d.y;}
/* the studio that shiny things mirror: a dim blue room, a wide window above on the left, a strip on the right */
vec3 env(vec3 r,float e){vec3 c=mix(vec3(.05,.045,.10),vec3(.17,.21,.42),smoothstep(-.7,.1,r.y));c=mix(c,vec3(.52,.60,.82),smoothstep(0.,1.,r.y));
 if(r.y>.02){vec2 u=r.xz/r.y;c+=vec3(5.2,5.,4.6)*bx(u-vec2(-.72,-.32),vec2(.60,.40),e)*(1.-.75*smoothstep(.05,.0,abs(u.x+.72))*smoothstep(.2,.05,e));c+=vec3(.9,1.05,1.5)*bx(u-vec2(1.35,-.1),vec2(.16,.8),e);}return c;}
float shd(){if(sp.x<0.||sp.y<0.||sp.x>1.||sp.y>1.)return 1.;
 /* compared by hand: the hardware comparison gives nothing on some iPhones (seen in the simulator) */
 vec2 q=sp.xy/px-.5,b=floor(q),f=q-b;vec4 wx=vec4(1.-f.x,1.,1.,f.x),wy=vec4(1.-f.y,1.,1.,f.y);float t=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)t+=wx[i]*wy[j]*step(sp.z,texture(Z,(b+vec2(i,j)-.5)*px).r);return t/9.;}
float ht(vec2 p){p.x=abs(p.x);if(p.y+p.x>1.)return length(p-vec2(.25,.75))-.3535;vec2 a=p-vec2(0,1),b=p-.5*max(p.x+p.y,0.);return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y);}
vec3 bump(vec3 n,float h){vec3 x=dFdx(wp),y=dFdy(wp),a=cross(y,n),b=cross(n,x);float d=dot(x,a);return normalize(abs(d)*n-sign(d)*(dFdx(h)*a+dFdy(h)*b));}
void main(){vec3 n=normalize(wn),v=normalize(E-wp),c=vc;int m=int(vm+.01);float s=shd(),g=.55,f0=.045,ex=90.,ks=.9,met=0.,ea=.05,wrap=0.;
 if(m==9){vec2 q=abs(wp.xz)-7.2;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-1.;float a=(.58*exp(-max(d,0.)*.75)+.34*(1.-s))*smoothstep(4.2,1.4,d);o=vec4(vec3(.012,.018,.07)*a,a)*al;return;}
 if(m==6){c=T;if(vm>6.4)c=vc;g=1.3;ks=2.2;ex=160.;f0=.075;wrap=.3;ea=.035;}
 if(m==0){g=.16;ks=.18;ex=20.;ea=.3;}
 if(m==1){g=.75;ks=.8;ea=.07;}
 if(m==2){met=1.;ex=60.;ea=.12;}
 if(m==3){bool k=abs(wp.x)>abs(wp.z);vec2 u=k?wp.zx:wp.xz;float w=ns(vec2(u.x*.55,u.y*9.)+ns(u*vec2(.8,2.5))*1.6),fi=ns(vec2(u.x*2.5,u.y*46.));c*=mix(.62,1.28,w)*mix(.86,1.1,fi);c=mix(c,c*vec3(1.12,.92,.75),w);n=bump(n,(w*.5+fi*.5)*.006*smoothstep(.15,.6,n.y));g=.7;ks=.7;ex=70.;ea=.12;}
 if(m==4){float f=ns(wp.xz*34.)*.5+ns(wp.xz*71.)*.5;c*=mix(.8,1.18,f);n=bump(n,f*.02);g=.1;ks=.05;ex=8.;ea=.4;c+=vec3(.10,.15,.34)*pow(1.-max(dot(n,v),0.),2.);}
 if(m==7){vec2 k=wp.x<0.?vec2(-4.5,4.5):vec2(4.5,-4.5);vec2 u=(wp.xz-k)/2.1+.5;c=texture(A,vec2((u.x+(wp.x<0.?0.:1.))*.5,u.y)).rgb;g=.35;ks=.35;}
 if(m==5){vec3 a=abs(op);vec2 u;float f;if(a.y>=a.x&&a.y>=a.z){u=op.xz;f=op.y>0.?1.:6.;}else if(a.z>=a.x){u=vec2(op.x,-op.y);f=op.z>0.?2.:5.;}else{u=vec2(op.z,-op.y);f=op.x>0.?3.:4.;}
  float d=9.,q=.235;vec2 b=abs(u);if(f==3.||f==5.)d=length(u);if(f==2.||f==3.)d=min(d,min(length(u-q),length(u+q)));if(f>3.5)d=min(d,length(b-q));if(f==6.)d=min(d,length(vec2(b.x-q,u.y)));d-=.088;if(f==1.)d=ht(vec2(u.x,-u.y)/.44+vec2(0,.56))*.44;
  float w=fwidth(d),k=smoothstep(w,-w,d);c=mix(vec3(1.,.985,.95),f==1.||f==6.?vec3(.90,.07,.30):vec3(.17,.09,.29),k);n=bump(n,-.03*smoothstep(.012,-.05,d));g=1.;ks=1.2;ex=120.;f0=.045;ea=.04;wrap=.15;}
 c*=c;float ao=1.;for(int i=0;i<9;i++){vec3 d=O[i].xyz-wp;float r=O[i].w;if(r<=0.)continue;ao*=1.-.62*exp(-dot(d.xz,d.xz)/(r*r)*1.5)*exp(-max(d.y,0.)*1.3)*exp(-max(-d.y,0.)*5.)*max(n.y,0.);}
 if(m==0||m==1)ao*=mix(.42,1.,smoothstep(-.06,.13,wp.y));
 float nl=dot(n,L),nv=max(dot(n,v),0.),d=max((nl+wrap)/(1.+wrap),0.)*mix(s,1.,wrap*.35);
 vec3 am=mix(vec3(.17,.14,.20),vec3(.37,.40,.50),n.y*.5+.5),key=vec3(1.02,.95,.82),r=reflect(-v,n),hv=normalize(L+v),e=env(r,ea);
 float f=f0+(1.-f0)*pow(1.-nv,5.),k=pow(max(dot(n,hv),0.),ex)*s*step(0.,nl);vec3 q;
 if(met>.5)q=c*(e*1.15+key*d*.45+am*.35)*mix(.5,1.,ao)+key*k*.8;
 else q=c*(am*ao+key*d)+e*f*g*mix(.35,1.,s)*ao+key*k*ks*.5;
 if(m==6||m==5)q+=c*vec3(.55,.6,.9)*pow(1.-nv,2.5)*.35;
 q*=li;q=mix(q,.62+.38*(1.-exp(-(q-.62)/.38)),step(.62,q));q=sqrt(clamp(q,0.,1.));
 float a=al;if(al<1.)a=clamp(al+.55*pow(1.-nv,2.),0.,1.);o=vec4(q*a,a);}`;
 /* light on the board: lit squares, rings, frames, a beam of light, arrows */
 const VX=`#version 300 es
layout(location=0)in vec2 p;uniform mat4 V;uniform vec4 P,Q;uniform vec3 R;out vec2 u;void main(){u=p;vec3 w=Q.y>3.5&&Q.y<4.5?P.xyz+R*p.x*P.w+vec3(0,(p.y*.5+.5)*Q.x,0):P.xyz+vec3(p.x*P.w,0,p.y*Q.x);gl_Position=V*vec4(w,1.);}`;
 const FX=`#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform vec4 Q,C;uniform float al;
float rb(vec2 p,float h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){float a=0.;int t=int(Q.y+.5);vec3 c=C.rgb;
 if(t==0){float d=rb(u,.90,.16);a=smoothstep(.03,-.03,d)*(.80+.2*smoothstep(-.34,0.,d));c=mix(c,vec3(1),.55*smoothstep(-.13,-.03,d));}
 if(t==1){float r=length(u);a=smoothstep(.13,.02,abs(r-.80))+.35*smoothstep(.85,.3,r)+.4*smoothstep(1.,.8,r)*step(.8,r);}
 if(t==2){float d=rb(u,.86,.2);a=smoothstep(.040,.014,abs(d))+.75*exp(-abs(d)*13.);c=mix(c,vec3(1),.75*smoothstep(.04,.0,abs(d)));}
 if(t==3){float g=cos(Q.z),s=sin(Q.z);vec2 p=vec2(g*u.x+s*u.y,-s*u.x+g*u.y);float d=abs(p.x+abs(p.y)*.9-.34)-.20;a=smoothstep(.05,-.03,d)*smoothstep(.70,.64,abs(p.y));}
 if(t==4){float y=u.y*.5+.5;a=pow(1.-y,1.6)*smoothstep(1.,.35,abs(u.x))*.75;}
 if(t==5){a=pow(max(1.-length(u),0.),1.6);}
 a=clamp(a,0.,1.)*C.a;o=vec4(c*a,a*(t==4||t==5?.35:1.));}`;

 let cv=null,gl=null,g2=null,P0,P1,PS,ms={},sm=null,smF=null,at=null,SM=1024,who='',W=0,H=0,hh=0,D=1,Dm=1,raf=0,hot=0,tws=[],host=null,VP=null,EY=[0,0,0],slow=0,lastT=0;
 const cam={yaw:0,pit:0,z:1,dx:0,dz:0,ty:0,tp:0,vy:0,vp:0,tilt:0},S={tok:{},die:{x:4.5,y:TF+DS/2,z:4.5,q:I4.slice(),s:1,v:1},turn:'',go:false,can:[],sel:null,tr:null,t0:0};
 const bare=(a,b)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,a],[gl.FRAGMENT_SHADER,b]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);p['s'+t]=h}gl.linkProgram(p);return p};
 const uni=p=>{if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw new Error('l3 '+gl.getProgramInfoLog(p)+[gl.VERTEX_SHADER,gl.FRAGMENT_SHADER].map(t=>gl.getShaderInfoLog(p['s'+t])).join(' '));const u={};for(let i=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)-1;i>=0;i--){const n=gl.getActiveUniform(p,i).name;u[n.replace('[0]','')]=gl.getUniformLocation(p,n)}p.u=u;return p};
 function load(m){const a=gl.createVertexArray();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.v),gl.STATIC_DRAW);[[3,0],[3,12],[3,24],[1,36]].forEach(([n,o],i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,40,o)});gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(m.i),gl.STATIC_DRAW);gl.bindVertexArray(null);return{a,n:m.i.length}}
 function init(){shK='';P0=bare(VS,FS);P1=bare(VX,FX);PS=bare(`#version 300 es
layout(location=0)in vec3 p;layout(location=3)in float m;uniform mat4 V,M;void main(){gl_Position=m>8.5?vec4(9,9,9,1):V*M*vec4(p,1.);}`,`#version 300 es
void main(){}`);[P0,P1,PS].forEach(uni);
  ms={bd:load(board(me,other(me))),pw:load(pawn()),di:load(die()),ba:load(ball())};who=me;
  const q=gl.createVertexArray();gl.bindVertexArray(q);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);ms.qd=q;
  sm=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,sm);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SM,SM);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  smF=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,smF);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,sm,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  at=gl.createTexture();faces()}
 /* the two pictures (or first letters) that lie in the yards */
 function faces(){const N=256,c=document.createElement('canvas');c.width=N*2;c.height=N;const g=c.getContext('2d'),up=()=>{gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,at);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.activeTexture(gl.TEXTURE0)};
  [me,other(me)].forEach((w,i)=>{const C=COL[w],h=g.createRadialGradient(i*N+N*.4,N*.35,10,i*N+N/2,N/2,N*.7);h.addColorStop(0,C[1]);h.addColorStop(1,C[0]);g.fillStyle=h;g.fillRect(i*N,0,N,N);g.fillStyle=w==='hassan'?'#5a2a00':'#fff';g.font='900 '+N*.5+'px Tajawal,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText([...(nm(w)||'?')][0].toUpperCase(),i*N+N/2,N*.54);
   const u=avImg(w);if(u){const im=new Image();if(!/^(data|blob):/.test(u))im.crossOrigin='anonymous';im.onload=()=>{const s=Math.min(im.width,im.height);const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,N,N);try{x.getImageData(0,0,1,1)}catch(z){return}g.drawImage(t,i*N,0);if(gl&&!gl.isContextLost()){up();kick()}};im.src=u}});up()}

 /* ---------- the camera ---------- */
 const FV=23*PI/180,PIT=58*PI/180;let dist=40,oy=0;
 function view(yaw,pit,ds,tx,tz){const e=[tx+ds*Math.sin(yaw)*Math.cos(pit),ds*Math.sin(pit),tz+ds*Math.cos(yaw)*Math.cos(pit)],f=1/Math.tan(FV/2),a=W/H,n=6,r=150;return[mul(new Float32Array([f/a,0,0,0,0,f,0,0,0,-oy,-(r+n)/(r-n),-1,0,0,-2*r*n/(r-n),0]),look(e,[tx,0,tz],[0,1,0])),e]}
 const cl=(m,x,y,z)=>{const w=m[3]*x+m[7]*y+m[11]*z+m[15];return[(m[0]*x+m[4]*y+m[8]*z+m[12])/w,(m[1]*x+m[5]*y+m[9]*z+m[13])/w]};
 /* as near as the whole board allows, in the middle of the free space */
 function fit(){const pts=[];for(const x of[-8.25,8.25]){pts.push([x,.35,8.25],[x,-1.05,8.25],[x,.35,-8.25],[x*.6,1.9,-6])}let a=16,b=110;oy=0;for(let i=0;i<26;i++){dist=(a+b)/2;const[m]=view(0,PIT,dist,0,0),q=pts.map(p=>cl(m,...p)),y=q.map(p=>p[1]),k=Math.max(...y)-Math.min(...y);if(q.every(p=>Math.abs(p[0])<=.985)&&k<=2*hh/H)b=dist;else a=dist;oy=-(Math.max(...y)+Math.min(...y))/2*0}
  dist=b;const[m]=view(0,PIT,dist,0,0),y=pts.map(p=>cl(m,...p)[1]);oy=-(Math.max(...y)+Math.min(...y))/2}
 function cameraNow(){const yw=cam.yaw+cam.tilt,ds=dist*cam.z*(1+.16*Math.abs(yw));[VP,EY]=view(yw,clamp(PIT+cam.pit,.42,1.5),ds,cam.dx,cam.dz)}

 /* ---------- drawing ---------- */
 const SHV=mul(new Float32Array([1/11.6,0,0,0,0,1/11.6,0,0,0,0,-2/44,0,0,0,-1,1]),look(LT.map(v=>v*22),[0,0,0],[0,0,-1]));
 const M0=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 const mat=k=>{const a=Math.hypot(k.rx,k.rz),q=a>1e-4?qa(k.rx,0,k.rz,a):I4,w=k.s/Math.sqrt(k.k);return trs(k.x,k.y,k.z,q,w,k.s*k.k,w)};
 let shK='';/* what the shadow map shows now */
 function draw(now){if(g2)return flat(now);if(!gl||gl.isContextLost())return;const t=now/1000;cameraNow();
  const L=[],T=Object.values(S.tok),occ=new Float32Array(36);T.forEach((k,i)=>{const can=S.can.includes(k.id),up=(S.sel&&S.sel.id===k.id?.34+.05*Math.sin(t*5):can?Math.abs(Math.sin(t*4.4+k.i*.7))*.2*clamp((S.t0+HINT-now)/700,0,1):0)*(k.mv?0:1),o={...k,y:k.y+up};if(S.sel&&S.sel.eat&&S.sel.eat.includes(k.id))o.rz+=Math.sin(t*34)*.07;L.push([ms.pw,mat(o),hex(COL[k.w][0]),1]);if(i<8)occ.set([o.x,o.y,o.z,.66*k.s],i*4)});
  const d=S.die;occ.set([d.x,d.y-DS*.5*d.s,d.z,1.35*d.s],32);L.push([ms.di,trs(d.x,d.y,d.z,d.q,DS*d.s,DS*d.s,DS*d.s),[1,1,1],1]);
  /* shadows */
  gl.enable(gl.DEPTH_TEST);gl.depthMask(true);const put=(p,m,M)=>{gl.uniformMatrix4fv(p.u.M,false,M);gl.bindVertexArray(m.a);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_INT,0)};
  let sk='';for(const o of L)for(let i=0;i<15;i++)sk+=o[1][i].toFixed(3)+',';if(sk!==shK){shK=sk;/* only when a piece or the die has moved */
  gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,smF);gl.viewport(0,0,SM,SM);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2.2,5);gl.useProgram(PS);gl.uniformMatrix4fv(PS.u.V,false,SHV);
  put(PS,ms.bd,M0);L.forEach(o=>put(PS,o[0],o[1]));gl.disable(gl.POLYGON_OFFSET_FILL)}
  /* the scene */
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(P0);const u=P0.u;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,sm);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,at);gl.uniform1i(u.Z,0);gl.uniform1i(u.A,1);
  gl.uniformMatrix4fv(u.V,false,VP);gl.uniformMatrix4fv(u.S,false,SHV);gl.uniform3fv(u.E,EY);gl.uniform3fv(u.L,LT);gl.uniform1f(u.px,1/SM);gl.uniform1f(u.li,1);gl.uniform4fv(u.O,occ);
  const one=o=>{gl.uniform3fv(u.T,o[2]);gl.uniform1f(u.al,o[3]);put(P0,o[0],o[1])};gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);one([ms.bd,M0,[1,1,1],1]);L.forEach(one);
  /* light: whose turn, what can move, where the chosen piece goes */
  gl.useProgram(P1);gl.depthMask(false);gl.bindVertexArray(ms.qd);const x=P1.u;gl.uniformMatrix4fv(x.V,false,VP);gl.uniform3f(x.R,Math.cos(cam.yaw+cam.tilt),0,-Math.sin(cam.yaw+cam.tilt));
  const fx=(k,X,Y,Z,a,b,c,al,r)=>{if(al<=.004)return;gl.uniform4f(x.P,X,Y,Z,a);gl.uniform4f(x.Q,b,k,r||0,0);gl.uniform4f(x.C,c[0],c[1],c[2],al);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)},wh=[1,1,1],lf=clamp((hot-now)/700,0,1),lv=(a,b)=>b+(a-b)*lf;/* lv(alive, at rest) */
  if(S.turn){const s=S.turn===me?1:-1,p=.72+.28*Math.sin(t*3.2);fx(2,-4.5*s,.40,4.5*s,3.35,3.35,[1,.93,.60],lv(p,.9))}
  if(S.go){const p=lv(.6+.4*Math.sin(t*4.6),.9);fx(2,4.5,.40,4.5,3.35,3.35,[1,.80,.30],p);fx(5,4.5,TF+.02,4.5,2.45,2.45,[1,.78,.36],.75*p)}
  if(S.tr){const R=S.tr,c=hex(COL[R.w][0]);R.p.forEach((p,i)=>{const e=(now-R.t0)/R.d-i,a=e<0?.62*clamp((now-R.t0)/160-i*.18,0,1):.62*clamp(1-(e-.25)/1.1,0,1);if(i)fx(0,p.x,p.y+.012,p.z,.465,.465,c,a)})}
  T.forEach(k=>{if(!S.can.includes(k.id)||k.mv||S.sel&&S.sel.id===k.id)return;const p=lv(.5+.5*Math.sin(t*5),.6);fx(1,k.x,k.y+.02,k.z,.58*k.s+.12*p,.58*k.s+.12*p,[.10,.40,1],S.sel?.5:1)});
  const s=S.sel;let gh=null;if(s){const c=hex(COL[me][0]),dk=hex(COL[me][2]),q=s.p[s.p.length-1],n=s.p.length-1,e=(now-s.t0)/1000,k=S.tok[s.id];
   fx(1,k.x,s.p[0].y+.02,k.z,.74,.74,[.10,.40,1],1);
   if(!s.out)for(let i=1;i<=n;i++){const p=s.p[i],o=s.p[i-1],a=clamp((e-i*.045)/.12,0,1),w=lv(.74+.26*Math.sin(t*7-i*1.05),.85);fx(0,p.x,p.y+.012,p.z,.465,.465,c,a*w*(i===n?.5:.95));if(i<n){const r=s.p[i+1];fx(3,p.x,p.y+.03,p.z,.4,.4,wh,a,Math.atan2(r.z-p.z,r.x-p.x))}}
   const a=clamp((e-(s.out?.18:n*.045))/.18,0,1),w=lv(.5+.5*Math.sin(t*5),.5),cc=s.eat.length?[1,.16,.2]:c;fx(1,q.x,q.y+.03,q.z,.62+.12*w,.62+.12*w,cc,a);fx(4,q.x,q.y,q.z,.5,2.7,s.eat.length?[1,.35,.3]:hex(COL[me][1]),a*(.8+.2*w));
   gl.useProgram(P0);const bob=.12+lv(.07*Math.sin(t*3.4),0);
   if(s.out)for(let i=1;i<8;i++){const h=i/8,b=clamp((e-i*.022)/.1,0,1)*.1*lv(1+.35*Math.sin(t*7-i),1),A=s.p[0];gl.uniform3fv(u.T,c);gl.uniform1f(u.al,1);gl.depthMask(true);put(P0,ms.ba,trs(mix(A.x,q.x,h),mix(A.y+1,q.y+.7,h)+1.9*4*h*(1-h),mix(A.z,q.z,h),I4,b,b,b))}
   /* a glass copy of the piece on its new place */
   if(!s.eat.length||1){const G=trs(q.x,q.y+(s.eat.length?1.45+bob*1.6:bob),q.z,I4,q.s*a,q.s*a,q.s*a);gl.uniform3fv(u.T,c);gl.uniform1f(u.al,.60);gl.colorMask(false,false,false,false);gl.depthMask(true);put(P0,ms.pw,G);gl.colorMask(true,true,true,true);gl.depthFunc(gl.LEQUAL);put(P0,ms.pw,G);gl.depthFunc(gl.LESS)}}
  gl.depthMask(true);gl.bindVertexArray(null)}

 /* ---------- the same from above, for phones without WebGL2 ---------- */
 const im={},img=(k,s)=>{if(im[k])return im[k].ok?im[k]:null;const i=new Image();im[k]=i;i.onload=()=>{i.ok=1;kick()};i.src='data:image/svg+xml,'+encodeURIComponent(s.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="'+(k==='b'?900:120)+'" height="'+(k==='b'?900:162)+'" '));return null};
 const fc=()=>Math.min(W,hh)/16.2,fp=(x,y,z)=>{const c=fc();return[W/2+x*c,H/2+(z-y*.42)*c]};
 function flat(now){const g=g2,c=fc(),t=now/1000,b=img('b',luBoard(me,other(me),'f'));g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);const o=fp(-7.5,0,-7.5),R=(x,z,s,k,a)=>{const p=fp(x,0,z);g.globalAlpha=a;g.fillStyle=k;g.beginPath();g.arc(p[0],p[1],s*c,0,7);g.fill();g.globalAlpha=1};
  g.fillStyle='#c98f3a';g.beginPath();if(g.roundRect)g.roundRect(o[0]-.4*c,o[1]-.4*c,15.8*c,15.8*c,.8*c);else g.rect(o[0]-.4*c,o[1]-.4*c,15.8*c,15.8*c);g.fill();if(b)g.drawImage(b,o[0],o[1],15*c,15*c);
  if(S.sel)S.sel.p.forEach((p,i)=>{if(i)R(p.x,p.z,i===S.sel.p.length-1?.48:.24,COL[me][0],.9)});
  Object.values(S.tok).sort((a,b)=>a.z-b.z).forEach(k=>{const s=img(k.w,luPawn(k.w,'f').replace('>','>'+luDefs('f')));if(S.can.includes(k.id))R(k.x,k.z,.55,'#fff',.8);if(!s)return;const p=fp(k.x,k.y+(S.sel&&S.sel.id===k.id?.5:0),k.z),h=1.6*c*k.s;g.drawImage(s,p[0]-h*.37,p[1]-h*.86,h*.74,h)});
  const d=S.die,p=fp(d.x,d.y,d.z),h=1.1*c,v=d.mv?1+Math.floor(t*14)%6:d.v;g.save();g.translate(p[0],p[1]);if(d.mv)g.rotate(t*9);g.fillStyle='#fffaf0';g.fillRect(-h,-h,2*h,2*h);(v===1?[[30,30]]:LUP[v]).forEach(q=>{g.fillStyle=v===1||v===6?'#e0245e':'#33204d';g.beginPath();g.arc((q[0]/30-1)*h,(q[1]/30-1)*h,h*(v===1?.34:.19),0,7);g.fill()});g.restore()}

 /* ---------- time ---------- */
 function tick(now){raf=0;const dt=Math.min(.04,(now-lastT)/1000);if(now-lastT<200&&gl&&!document.hidden){slow=now-lastT>25?slow+1:Math.max(0,slow-.5);if(slow>26&&Dm>.5){Dm*=.8;slow=0;size()}}lastT=now;
  const l=tws;tws=[];for(const a of l){if(a.done)continue;const k=clamp((now-a.t0)/a.d,0,1);if(k<1)tws.push(a);a.f(a.e?a.e(k):k,k);if(k>=1){a.done=1;a.r()}}
  /* the finger turned the board: it swings back */
  let sw=false;if(!cam.held)for(const[p,v]of[['yaw','vy'],['pit','vp']]){if(Math.abs(cam[p])>.0008||Math.abs(cam[v])>.004){cam[v]+=(-cam[p]*70-cam[v]*11)*dt;cam[p]+=cam[v]*dt;sw=true}else cam[p]=cam[v]=0}else sw=true;
  draw(now);if((tws.length||now<hot||sw||S.shk)&&cv&&cv.isConnected)raf=requestAnimationFrame(tick)}
 const HINT=9000;/* how long the board calls (glow, hopping pieces): every second of it draws 60 pictures, 24 s made the phone warm */
 function kick(msec){hot=Math.max(hot,performance.now()+(msec||0));if(!raf&&cv&&cv.isConnected){lastT=performance.now();raf=requestAnimationFrame(tick)}}
 /* f(eased, linear) over d ms. It also ends when the page draws no frames (hidden) */
 const tw=(d,f,e)=>new Promise(r=>{const a={t0:performance.now(),d:Math.max(1,d),f,e,r};tws.push(a);kick();setTimeout(()=>{if(!a.done){a.done=1;tws=tws.filter(x=>x!==a);f(1,1);r();kick()}},a.d+600)});
 function size(){if(!host||!cv)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;W=w;hh=h;H=h+140;const px=(window.devicePixelRatio||1);D=Math.min(px,3,Math.sqrt(2.6e6/(W*H)))*(gl?Dm:1);const a=Math.round(W*D),b=Math.round(H*D);if(cv.width!==a||cv.height!==b){cv.width=a;cv.height=b}cv.style.width=W+'px';cv.style.height=H+'px';if(gl){fit();cameraNow()}kick()}
 function mount(el){host=el;if(!cv||who&&who!==me){make()}el.prepend(cv);size()}
 function make(){cv=document.createElement('canvas');cv.className='lucv';cv.setAttribute('aria-hidden','true');gl=g2=null;
  if(!window.__lu2d)try{gl=cv.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});if(gl)init()}catch(x){try{console.error(x)}catch(y){}gl=null;cv=document.createElement('canvas');cv.className='lucv'}
  if(!gl){g2=cv.getContext('2d');who=me;return}
  cv.addEventListener('webglcontextlost',e=>e.preventDefault());cv.addEventListener('webglcontextrestored',()=>{try{init();size()}catch(x){}})}

 /* ---------- what ludo.js calls ---------- */
 /* the place of a piece: p = -1 in the yard, 0-55 on the way, 56 home. Seen from me: my yard is at the bottom left */
 function pos(w,p,i,np){let x,z,y=TH,s=1;if(p<0){const a=np===2?[i?1.42:-1.42,-1.42]:[i%2?1.42:-1.42,i>1?1.42:-1.42];x=-4.5+a[0];z=4.5+a[1];y=YF+.01;s=1.18}else if(p<51){x=LUT[p][1]-7;z=LUT[p][0]-7;s=1.1}else if(p<56){x=0;z=6-(p-51);s=1.1}else{x=(i-(np-1)/2)*.6;z=1.16;s=.7}return w===me?{x,y,z,s}:{x:-x,y,z:-z,s}}
 function tokens(list){S.tok={};list.forEach(({w,i,p})=>{S.tok[w+i]={id:w+i,w,i,x:p.x,y:p.y,z:p.z,s:p.s,k:1,rx:0,rz:0}});S.sel=S.tr=null;S.can=[];kick()}
 function put(id,p,ms2){const k=S.tok[id];if(!k)return;if(Math.hypot(k.x-p.x,k.z-p.z,k.y-p.y)+Math.abs(k.s-p.s)<.002)return;const a={x:k.x,y:k.y,z:k.z,s:k.s};if(!ms2){Object.assign(k,p);kick();return}k.g=(k.g||0)+1;const g=k.g;tw(ms2,e=>{if(k.g!==g||k.mv)return;for(const n of['x','y','z','s'])k[n]=mix(a[n],p[n],e)},eo)}
 /* square by square; h = how high a jump is. step(n) when it lands */
 async function hop(id,pts,T,o){o=o||{};const k=S.tok[id],n=pts.length-1,h=o.h||.62;if(!k)return;k.mv=1;k.g=(k.g||0)+1;const a={x:k.x,y:k.y,z:k.z,s:k.s};let at=0;if(o.w)S.tr={w:o.w,p:pts,t0:performance.now(),d:T/n};
  await tw(T,(e,q)=>{const f=Math.min(n-1e-6,q*n),i=Math.floor(f),u=clamp((f-i-.07)/.86,0,1),A=i?pts[i]:a,B=pts[i+1],up=4*u*(1-u),c=f-i<.07?1-(f-i)/.07:f-i>.93?(f-i-.93)/.07:0;k.x=mix(A.x,B.x,u);k.z=mix(A.z,B.z,u);k.y=mix(A.y,B.y,u)+up*h;k.s=mix(A.s,B.s,u);k.k=1+.1*up-.16*c;const dx=B.x-A.x,dz=B.z-A.z,l=Math.hypot(dx,dz)||1,ln=.2*Math.sin(u*2*PI);k.rx=dz/l*ln;k.rz=-dx/l*ln;while(at<i){at++;if(o.step)o.step(at)}},null);
  while(at<n){at++;if(o.step)o.step(at)}Object.assign(k,{x:pts[n].x,y:pts[n].y,z:pts[n].z,s:pts[n].s,rx:0,rz:0,k:1,mv:0});tw(260,e=>{if(!k.mv)k.k=1-.2*Math.sin(e*PI*2.2)*(1-e)});kick(900)}
 /* thrown back to the yard, head over heels */
 async function fly(id,to,T){const k=S.tok[id];if(!k)return;k.mv=1;k.g=(k.g||0)+1;const a={x:k.x,y:k.y,z:k.z,s:k.s},dx=to.x-a.x,dz=to.z-a.z,l=Math.hypot(dx,dz)||1,tn=2*PI*3;await tw(T,(e,q)=>{const m=q<.12?0:(q-.12)/.88;k.x=mix(a.x,to.x,m);k.z=mix(a.z,to.z,m);k.y=mix(a.y,to.y,m)+4*m*(1-m)*4.6;k.s=mix(a.s,to.s,m);const r=tn*m;k.rx=dz/l*r;k.rz=-dx/l*r;k.k=q<.12?1-.35*Math.sin(q/.12*PI/2):1});Object.assign(k,{x:to.x,y:to.y,z:to.z,s:to.s,rx:0,rz:0,k:1,mv:0});tw(300,e=>{if(!k.mv)k.k=1-.24*Math.sin(e*PI*2.2)*(1-e)})}
 async function drop(){const t=Object.values(S.tok);await Promise.all(t.map((k,n)=>{const y=k.y;k.y=y+9;k.mv=1;return new Promise(r=>setTimeout(r,60+n*55)).then(()=>tw(620,e=>{const b=e<.55?1-Math.pow(e/.55,2):e<.82?.11*(1-Math.pow((e-.685)/.135,2)):.02*(1-Math.pow((e-.91)/.09,2));k.y=y+9*Math.max(0,b)*(e<.55?1:.9);k.k=e<.55?1.08:1-.12*Math.max(0,1-Math.abs(e-.57)/.05)})).then(()=>{k.y=y;k.k=1;k.mv=0})}))}

 /* the die. Faces: 1 up, 6 down, 2 to me, 5 away, 3 right, 4 left; QF turns the wanted one up */
 const QF={1:I4,6:qa(1,0,0,PI),2:qa(1,0,0,-PI/2),5:qa(1,0,0,PI/2),3:qa(0,0,1,PI/2),4:qa(0,0,1,-PI/2)},YAW=()=>rnd(-.34,.06),rest=v=>qm(qa(0,1,0,YAW()),QF[v]);
 const ext=q=>{const m=trs(0,0,0,q,1,1,1);return DS/2*Math.max(0,(Math.abs(m[1])+Math.abs(m[5])+Math.abs(m[9])-1)*.83+1)};
 function dieAt(mine,v){const d=S.die,s=mine?1:-1;d.v=v||1;d.q=rest(d.v);d.x=4.5*s;d.z=4.5*s;d.y=TF+DS/2;d.s=1;d.mv=0;kick()}
 async function toss(v,T,o){o=o||{};const d=S.die,s=d.x>0?1:-1,a={x:d.x,y:d.y,z:d.z,q:d.q.slice()},c=4.5*s,A=rnd(-.2*PI,.2*PI)+(Math.random()<.5?0:PI),r1=rnd(1,1.35),L1=[c+Math.cos(A)*r1,c+Math.sin(A)*r1*.8],L2=[c-Math.cos(A)*r1*.55,c-Math.sin(A)*r1*.5],F=[c+rnd(-.25,.25),c+rnd(-.2,.2)],dir=nrm([L2[0]-L1[0],0,L2[1]-L1[1]]),ax=[dir[2],0,-dir[0]],qf=rest(v),A1=rnd(2.1,2.6)*2*PI,A2=rnd(-1.4,1.4)*PI;
  const K=[0,.42,.66,.82,1],P=[[a.x,a.z],L1,L2,[mix(L2[0],F[0],.8),mix(L2[1],F[1],.8)],F],HT=[3.3,1.15,.34,0];d.mv=1;let b=0;
  await tw(T,(e,q)=>{let i=0;while(i<3&&q>=K[i+1])i++;const u=(q-K[i])/(K[i+1]-K[i]),E=q>=.86?1:1-Math.pow(1-q/.86,1.75);d.q=qm(qa(ax[0],0,ax[2],A1*(1-E)),qm(qa(0,1,0,A2*(1-E)),qf));if(q<.16)d.q=ql(a.q,d.q,q/.16);
   const w=i===3?eo(u):u;d.x=mix(P[i][0],P[i+1][0],w);d.z=mix(P[i][1],P[i+1][1],w);const g=TF+ext(d.q);d.y=i===0?mix(a.y-TF,ext(d.q),u)+TF+4*u*(1-u)*HT[0]:g+4*u*(1-u)*HT[i];while(b<i){b++;if(o.hit)o.hit(b)}});
  d.q=qf;d.v=v;d.x=F[0];d.z=F[1];d.y=TF+DS/2;d.mv=0;kick(700)}
 async function pass(mine,T){const d=S.die,s=mine?1:-1,a={x:d.x,y:d.y,z:d.z,q:d.q.slice()},t=[4.5*s,4.5*s],ax=nrm([t[1]-a.z,0,-(t[0]-a.x)]);d.mv=1;await tw(T,(e,q)=>{const m=q<.8?q/.8:1,h=q<.8?0:(q-.8)/.2;d.x=mix(a.x,t[0],m);d.z=mix(a.z,t[1],m);d.q=qm(qa(ax[0],0,ax[2],2*PI*eio(m)),a.q);d.y=mix(a.y,TF+DS/2,m)+(ext(d.q)-DS/2)+4*m*(1-m)*4+4*h*(1-h)*.4;d.s=1+.12*Math.sin(m*PI)});d.q=a.q;d.x=t[0];d.z=t[1];d.y=TF+DS/2;d.s=1;d.mv=0;tw(420,()=>{})}
 /* in the hand */
 let hd=0;function hold(on){const d=S.die;hd++;if(!on)return;const n=hd,q=d.q.slice(),x=d.x,z=d.z,y=TF+DS/2;d.mv=1;const go=()=>tw(240,(e,k)=>{if(n!==hd)return;const t=performance.now()/1000;d.y=y+1.5+.35*Math.sin(t*41);d.x=x+.4*Math.sin(t*33);d.z=z+.3*Math.cos(t*37);d.q=qm(qa(Math.sin(t*3),.4,Math.cos(t*2.3),t*15),q)}).then(()=>{if(n===hd)go()});go()}
 /* o: turn (role), go (the die may be thrown), can (ids that may move) */
 function marks(o){const c=(o.can||[]).join(),n=c!==S.can.join()||o.go!==S.go;S.turn=o.turn;S.go=!!o.go;S.can=o.can||[];if(n&&(S.can.length||S.go)){S.t0=performance.now();kick(HINT)}else kick();}
 /* the chosen piece: pts = its way, eat = ids that go home */
 function sel(id,pts,eat,out){if(!id){if(S.sel){S.sel=null;kick()}return}S.sel={id,p:pts,eat:eat||[],out:!!out,t0:performance.now()};kick(HINT)}
 const trailOff=()=>{const t=S.tr;setTimeout(()=>{if(S.tr===t){S.tr=null;kick()}},900)};
 async function intro(){if(g2||calm())return;const z=cam.z;await tw(1250,e=>{cam.yaw=.75*(1-e);cam.pit=-.22*(1-e);cam.z=1+.45*(1-e)},eio);cam.vy=cam.vp=0;cam.z=1}
 /* the camera leans in to what happened */
 function punch(p,k){if(g2||calm())return;tw(900,(e,q)=>{const a=Math.sin(Math.min(1,q/.3)*PI/2)*(q<.3?1:1-eio((q-.3)/.7));cam.z=1-k*a;cam.dx=p.x*.35*a*k*4;cam.dz=p.z*.35*a*k*4})}
 const orbit={on(){cam.held=true;cam.vy=cam.vp=0;kick()},to(dx,dy){cam.yaw=clamp(-dx/W*1.5,-.85,.85);cam.pit=clamp(dy/W*.9,-.34,.42);kick()},off(){cam.held=false;kick()}};
 /* world -> screen */
 function scr(x,y,z){const r=cv.getBoundingClientRect();if(g2){const p=fp(x,y,z);return{x:r.left+p[0]*r.width/W,y:r.top+p[1]*r.height/H}}if(!VP)cameraNow();const p=cl(VP,x,y,z);return{x:r.left+(p[0]+1)/2*r.width,y:r.top+(1-p[1])/2*r.height}}
 const at3=(id,h)=>{const k=S.tok[id];return k?scr(k.x,k.y+(h==null?.6:h),k.z):null},cell=()=>{const a=scr(-.5,0,0),b=scr(.5,0,0);return Math.hypot(a.x-b.x,a.y-b.y)};
 function stop(){tws.forEach(a=>{a.done=1;a.r()});tws=[];hd++;hot=0;S.sel=S.tr=null;Object.values(S.tok).forEach(k=>{k.mv=0;k.rx=k.rz=0;k.k=1});S.die.mv=0;cam.yaw=cam.pit=cam.vy=cam.vp=cam.dx=cam.dz=0;cam.z=1;cam.held=false}
 return{mount,size,pos,tokens,put,hop,fly,drop,dieAt,toss,pass,hold,marks,sel,trailOff,intro,punch,orbit,scr,at3,cell,stop,kick,S,cam,faces:()=>{if(gl&&!gl.isContextLost()){faces();kick()}},get flat(){return!!g2},get lost(){return!!(gl&&gl.isContextLost())},get cv(){return cv},_draw:draw}})();
window.__lu3=L3;
