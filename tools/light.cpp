// Offline sky visibility and soft sunlight bake for indexed world geometry.
// The BVH is shared across batches so neighbors can shade one another.
#include "bvh.h"
int main(int argc,char**argv){
    FILE*src=fopen("scene","rb");
    Index header[3];
    while(fread(header,sizeof(Index),3,src)==3){
        Index s=position.size(),n=header[0],m=header[1];
        chunks.push_back({s,n,header[2]});
        position.resize(s+n);normal.resize(s+n);
        vector<Index> elements(m);
        if(fread(position.data()+s,sizeof(Vec),n,src)!=n||
           fread(normal.data()+s,sizeof(Vec),n,src)!=n||
           fread(elements.data(),sizeof(Index),m,src)!=m)return 2;
        for(int i=0;i<int(m);i+=3){
            Vec a=position[s+elements[i]],b=position[s+elements[i+1]],c=position[s+elements[i+2]];
            tris.push_back({a,b-a,c-a,(a+b+c)*(1/3.f)});
        }
    }
    fclose(src);
    split(0,tris.size());
    const int nr=int(position.size()),samples=max(12,atoi(argv[1])),direct=max(4,samples/8);
    printf("%d vertices, %zu faces, %zu nodes, %d samples\n",nr,tris.size(),tree.size(),samples);
    vector<Vec> rays,solar;
    Vec sun=Vec{-.6106f,.6191f,-.4939f}.normalized(),right=sun.cross({0,1,0}).normalized(),up=sun.cross(right);
    for(int i=0;i<samples;i++){
        float y=(2.f*i+1)/samples-1.f,a=i*2.3999632f,r=sqrtf(1.f-y*y);
        rays.push_back({r*cosf(a),y,r*sinf(a)});
        if(i<direct)solar.push_back((sun+(up*sinf(a)+right*cosf(a))*(.051f*sqrtf((i+.5f)/direct))).normalized());
    }
    vector<uint8_t> out(nr*2);
    #pragma omp parallel for schedule(dynamic,192) num_threads(10)
    for(int i=0;i<nr;i++){
        const Vec n=normal[i],o=position[i]+n*.008f;
        float total=0.f,blocked=0.f,visible=0.f;
        for(auto d:rays){
            float f=d.dot(n);
            if(f<.025f)continue;
            f*=.648f+.352f*d.y;
            float depth=trace(o,d,2.8f);
            total+=f;
            blocked+=f*max(0.f,(1.f/(1+depth*depth*2.14f)-.057f)*1.06f);
        }
        if(n.dot(sun)>.012f){
            for(auto d:solar)visible+=trace(o,d,24.f)>=23.99f;
            visible/=direct;
        }
        out[2*i]=lroundf(255.f*clamp(1.f-blocked/max(total,.0001f),0.f,1.f));
        out[2*i+1]=lroundf(255.f*visible);
    }
    FILE*f=fopen("output","wb");
    for(auto c:chunks){
        Index span=c.count*2;
        fwrite(&c.key,4,1,f);fwrite(&span,4,1,f);
        fwrite(out.data()+c.start*2,1,span,f);
    }
    fclose(f);
}
