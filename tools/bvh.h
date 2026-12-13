#pragma once
// Shared triangle acceleration structure for sun visibility and diffuse transport.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <omp.h>
using namespace std;
using Index=uint32_t;
struct Vec {
    float x,y,z;
    Vec operator+(Vec b) const {return {x+b.x,y+b.y,z+b.z};}
    Vec operator-(Vec b) const {return {x-b.x,y-b.y,z-b.z};}
    Vec operator*(float s) const {return {x*s,y*s,z*s};}
    float operator[](int i) const {return i==0?x:(i==1?y:z);}
    float dot(Vec b) const {return x*b.x+y*b.y+z*b.z;}
    Vec cross(Vec b) const {return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    Vec normalized() const {return *this*(1.f/sqrtf(dot(*this)+1e-20f));}
};
Vec lo(Vec a,Vec b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
Vec hi(Vec a,Vec b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Tri {
    Vec a,e,f,center;
    // Visibility does not need vertex attributes. Omit the indices there
    // to preserve the original compact triangle layout and splitter.
#ifdef BVH_VERTEX_IDS
    Index i,j,k;
#endif
};
struct Hit {const Tri* tri=nullptr; float u=0,v=0;};
struct Chunk {Index start,count,key;};
struct Cell {
    Vec mn={1e6f,1e6f,1e6f},mx={-1e6f,-1e6f,-1e6f};
    int begin=0,end=0,left=0,right=0,axis=0;
};
vector<Vec> position,normal;
vector<Tri> tris;
vector<Cell> tree;
vector<Chunk> chunks;
int split(int start,int end){
    Cell c;
    int key=tree.size();
    tree.emplace_back();
    Vec a=c.mn,b=c.mx;
    for(int i=start;i<end;i++){
        auto t=tris[i];
        a=lo(a,t.center); b=hi(b,t.center);
        c.mn=lo(c.mn,t.a+lo({0,0,0},lo(t.e,t.f)));
        c.mx=hi(c.mx,t.a+hi({0,0,0},hi(t.e,t.f)));
    }
    if(end-start<=7){c.begin=start;c.end=end;}
    else{
        Vec s=b-a;
        int axis=s.y>s.x?1:0;
        if(s.z>s[axis])axis=2;
        float mid=(a[axis]+b[axis])*.5f;
        int k=partition(tris.begin()+start,tris.begin()+end,[axis,mid](const Tri&t){return t.center[axis]<mid;})-tris.begin();
        if(k==start||k==end)k=(start+end)/2;
        c.axis=axis;c.left=split(start,k);c.right=split(k,end);
    }
    tree[key]=c;return key;
}
// Only the shadow baker may stop at a non-nearest triangle. The diffuse
// transport pass needs the frontmost material and its barycentric weights.
template<bool closest=false>
float trace(Vec o,Vec d,float cap,Hit *hit=nullptr){
    const float ix=1.f/(d.x+1e-12f),iy=1.f/(d.y+1e-12f),iz=1.f/(d.z+1e-12f);
    int stack[128],n=1; stack[0]=0;
    const bool any=cap>10.f;
    while(n){
        const Cell&c=tree[stack[--n]];
        Vec a=c.mn-o,b=c.mx-o;
        float x=a.x*ix,X=b.x*ix,y=a.y*iy,Y=b.y*iy,z=a.z*iz,Z=b.z*iz;
        float nearT=max(max(min(x,X),min(y,Y)),max(0.f,min(z,Z)));
        float farT=min(min(max(x,X),max(y,Y)),min(cap,max(z,Z)));
        if(nearT>farT)continue;
        if(c.left){
            if(closest && d[c.axis]>0){stack[n++]=c.right;stack[n++]=c.left;}
            else{stack[n++]=c.left;stack[n++]=c.right;}
            continue;
        }
        for(int i=c.begin;i<c.end;i++){
            const auto&tri=tris[i];
            Vec p=d.cross(tri.f);
            float det=tri.e.dot(p);
            if(fabsf(det)<1e-10f)continue;
            Vec q=o-tri.a;
            float u=q.dot(p)/det;
            if(u<0||u>1)continue;
            Vec h=q.cross(tri.e);
            float v=d.dot(h)/det;
            if(v<0||u+v>1)continue;
            float t=tri.f.dot(h)/det;
            if(t>.002f&&t<cap){
                if constexpr(closest)*hit={&tri,u,v};
                else if(any||t<.027f)return t;
                cap=t;
            }
        }
    }
    return cap;
}
