// Diffuse radiance transfer. Solve two steps of the rendering equation on
// the original triangle meshes, splitting the colour-changing LED panels
// out as a separate basis function. Distances and normals are world space.
#define BVH_VERTEX_IDS
#include "bvh.h"

struct Flux {
    float r,g,b,panel;
    Flux operator+(Flux v) const {return {r+v.r,g+v.g,b+v.b,panel+v.panel};}
    Flux operator*(float t) const {return {r*t,g*t,b*t,panel*t};}
    Flux operator*(Flux v) const {return {r*v.r,g*v.g,b*v.b,panel*v.panel};}
};
struct Pigment {uint8_t rgb[3];};
struct Surface {uint8_t kind,emission,phase;};
struct Access {uint8_t sky,sun;};
vector<Flux> albedo,source;
float linear(float u){return u*u;}

void illuminate(int i,Pigment pigment,Surface mat,Access access,Pigment spill){
    const int type=mat.kind;
    const float a=access.sky/255.f,b=access.sun/255.f;
    const float sky=(.16f+.095f*normal[i].y)*a;
    const float sun=.62f*b*max(0.f,normal[i].dot({-.6106f,.6191f,-.4939f}));
    // Effective Lambertian reflectance. Stone receives the mean value of
    // the limestone texture. Small polished surfaces mostly reflect sharply.
    const float reflectance=type==2||type==5||type==9?.15f:
        type==12?.55f:type==13?.025f:type>=16&&type<=19?.34f:.73f;
    const float emission=type==8?1.33f:type<8?1.66f*(mat.emission/50.f):0.f;
    auto dye=[&](int k){return linear(pigment.rgb[k]/255.f);};
    auto direct=[&](int k,float dome,float daylight){
        float lamps=linear(spill.rgb[k]/118.f)*(.28f+.39f*a);
        return dye(k)*(emission+reflectance*(dome*sky+daylight*sun+lamps));
    };
    float mean=.2126f*dye(0)+.7152f*dye(1)+.0722f*dye(2);
    albedo[i]=Flux{dye(0),dye(1),dye(2),mean}*reflectance;
    source[i]={direct(0,.82f,1.f),direct(1,.908f,.74f),direct(2,1.f,.46f),float(type==13)};
}

bool load(){
    FILE* file=fopen("scene","rb");
    if(!file)return false;
    Index header[3];
    while(fread(header,sizeof(Index),3,file)==3){
        Index s=position.size(),count=header[0],m=header[1];
        chunks.push_back({s,count,header[2]});
        position.resize(s+count); normal.resize(s+count);
        albedo.resize(s+count); source.resize(s+count);
        vector<Index> elements(m);
        vector<Pigment> pigment(count),spill(count);
        vector<Access> access(count);
        vector<Surface> surface(count);
        if(fread(position.data()+s,sizeof(Vec),count,file)!=count||
           fread(normal.data()+s,sizeof(Vec),count,file)!=count||
           fread(elements.data(),sizeof(Index),m,file)!=m||
           fread(pigment.data(),sizeof(Pigment),count,file)!=count||
           fread(surface.data(),sizeof(Surface),count,file)!=count||
           fread(access.data(),sizeof(Access),count,file)!=count||
           fread(spill.data(),sizeof(Pigment),count,file)!=count)return false;
        for(Index i=0;i<count;i++)illuminate(s+i,pigment[i],surface[i],access[i],spill[i]);
        for(Index t=0;t<m;t+=3){
            Index i=s+elements[t],j=s+elements[t+1],k=s+elements[t+2];
            Vec a=position[i],b=position[j],c=position[k];
            tris.push_back({a,b-a,c-a,(a+b+c)*(1/3.f),i,j,k});
        }
    }
    fclose(file);
    if(tris.empty())return false;
    split(0,tris.size());
    return true;
}

vector<Flux> integrate(int samples,int start=0){
    // Stratify the projected disk with a golden angle. The cosine PDF
    // cancels the cosine and 1/pi from the diffuse BRDF. Reuse the same
    // deterministic pattern on neighbouring vertices to suppress sparkle.
    vector<Vec> disk(samples);
    for(int k=0;k<samples;k++){
        float r2=(k+.5f)/samples,r=sqrtf(r2),a=2.39996323f*k+.41f;
        disk[k]={r*cosf(a),r*sinf(a),sqrtf(1.f-r2)};
    }
    int size=position.size();
    vector<Flux> incoming(size);
    const double begin=omp_get_wtime();
    #pragma omp parallel for schedule(dynamic,96)
    for(int i=start;i<size;i++){
        Vec n=normal[i];
        if(n.dot(n)<.01f)continue;
        n=n.normalized();
        Vec o=position[i]+n*.0034f;
        Vec tangent=(fabsf(n.y)<.992f?Vec{0,1,0}:Vec{0,0,1}).cross(n).normalized();
        Vec bitangent=n.cross(tangent);
        Flux value{};
        for(Vec d:disk){
            Vec dir=tangent*d.x+bitangent*d.y+n*d.z;
            Hit h;
            trace<true>(o,dir,64.f,&h);
            if(!h.tri)continue; // Direct sky is already part of the visibility bake.
            const Tri& t=*h.tri;
            value=value+source[t.i]*(1.f-h.u-h.v)+source[t.j]*h.u+source[t.k]*h.v;
        }
        incoming[i]=value*(1.f/samples);
    }
    printf("%d vertices x %d rays in %.2fs\n",size-start,samples,omp_get_wtime()-begin);
    fflush(stdout);
    return incoming;
}

// A compact bilateral filter avoids blurring across creases or unrelated
// meshes, especially along the masks and the near edges of the LED walls.
void smooth(vector<Flux>& radiance){
    struct Sum {Flux value; float weight;};
    vector<Sum> sums(radiance.size());
    auto edge=[&](int i,int j){
        Vec d=position[i]-position[j];
        float weight=max(0.f,(normal[i].dot(normal[j])-.75f)*4.f)/(1+700.f*d.dot(d));
        if(weight<.02f)return;
        sums[i].value=sums[i].value+radiance[j]*weight;
        sums[j].value=sums[j].value+radiance[i]*weight;
        sums[i].weight+=weight;sums[j].weight+=weight;
    };
    for(auto& t:tris){edge(t.i,t.j);edge(t.j,t.k);edge(t.k,t.i);}
    for(size_t i=0;i<sums.size();i++)
        radiance[i]=(radiance[i]*6.f+sums[i].value)*(1.f/(6.f+sums[i].weight));
}

int main(int argc,char** argv){
    if(argc!=3||!load())return 2;
    const int samples=max(8,atoi(argv[1])),skip=atoi(argv[2]);
    printf("BVH with %zu triangles and %zu nodes\n",tris.size(),tree.size());
    auto first=integrate(samples);
    smooth(first);
    for(size_t i=0;i<first.size();i++)source[i]=first[i]*albedo[i];
    // In the alternate concert scene we need both passes for the ground
    // but only the first pass at venue vertices, to light the ground.
    const Index start=chunks.at(skip).start;
    auto second=integrate(max(8,samples/3),start);
    smooth(second);
    FILE* out=fopen("output","wb");
    if(!out)return 3;
    auto pack=[](float f){return uint8_t(lroundf(255*sqrtf(clamp(f,0.f,1.f))));};
    // Keep low and mid levels linear before sqrt encoding. Compress only
    // very bright emissive RGB to retain variation near practical lamps.
    // The LED basis stays independent for recolouring at runtime.
    auto lamp=[&](float f){
        constexpr float knee=.36f, range=1.f-knee;
        float excess=max(0.f,f-knee);
        return pack(min(f,knee)+excess*range/(excess+range));
    };
    for(auto c:chunks){
        if(c.start<start)continue;
        vector<uint8_t> values;
        for(Index i=c.start;i<c.start+c.count;i++){
            Flux v=first[i]+second[i];
            values.insert(values.end(),{lamp(v.r),lamp(v.g),lamp(v.b),pack(v.panel)});
        }
        Index span=c.count*4;
        if(fwrite(&c.key,4,1,out)!=1||fwrite(&span,4,1,out)!=1||
           fwrite(values.data(),1,span,out)!=span)return 4;
    }
    return fclose(out);
}
