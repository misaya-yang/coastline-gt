"""Measure the five existing log-linear CC0 hemispheres, without changing any image.
Run with numpy and Pillow. Output feeds the rain-only scene light in regional-rain.mjs.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image

def measure(path):
    rgb = np.asarray(Image.open(path).convert('RGB'), dtype=np.float64)
    linear = .2*np.expm1(rgb*(math.log(2)*7.6/255))
    h,w = linear.shape[:2]
    altitude = (1-(np.arange(h)+.5)/h)[:,None]*(math.pi/2)
    phi = ((np.arange(w)+.5)/w-.5)*(2*math.pi)
    up = np.sin(altitude)
    radius = np.cos(altitude)
    # Pixel solid angle in the lat-long projection times horizontal incidence.
    weights = up*radius
    def mean(field):
        return float((weights*field).sum()/(w*weights.sum()))
    radiance = linear @ np.array([.2126,.7152,.0722])
    diffuse = mean(radiance)
    opening = np.maximum(0,radiance-diffuse)
    xyz = np.array([mean(normal*opening) for normal in
                    (np.cos(phi)*radius,up,np.sin(phi)*radius)])
    direction = xyz / np.linalg.norm(xyz)
    colour = [mean(linear[...,i])/diffuse for i in range(3)]
    return [diffuse,mean(opening)/diffuse,*direction,*colour]

if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]/'assets/lighting/sky'
    for name in ('storm','alpine-rain','city-rain','ginestre-rain','bayin-rain'):
        print(f" '{name}':[{','.join(f'{x:.6f}' for x in measure(root/(name+'.sky.webp')))}],")
