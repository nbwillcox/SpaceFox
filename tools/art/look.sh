#!/bin/bash
# look.sh name ids... -> log/name.jpg
cd "$(dirname "$0")"; n=$1; shift; mkdir -p ../log/pv; rm -f ../log/pv/${n}_*; F=(); for i in "$@"; do F+=("../../assets/models/$i.glb"); done
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python look.py -- "../log/pv/$n.png" "${F[@]}" 2>&1 | grep -E "Error|Traceback|line "; python grid.py ../log/$n.jpg ${CELL:-320} 5 ../log/pv/${n}_*.png
