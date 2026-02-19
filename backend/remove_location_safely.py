#!/usr/bin/env python3
"""Safely remove all location-related code from TimeTracking.jsx"""
import re

def remove_location_code():
    with open('/app/frontend/src/pages/TimeTracking.jsx', 'r') as f:
        lines = f.readlines()
    
    output_lines = []
    i = 0
    while i < len(lines):
        line = lines[i]
        
        # Remove state declarations
        if re.search(r'const \[(startLocation|endLocation|locationTrail|currentUserLocation), set', line):
            output_lines.append('  // Location tracking removed\n')
            i += 1
            continue
        
        # Remove setState calls for location
        if re.search(r'set(StartLocation|EndLocation|LocationTrail|CurrentUserLocation)\(', line):
            i += 1
            continue
        
        # Replace location references in objects
        line = re.sub(r'locationTrail:\s*locationTrail\s*\|\|\s*\[\]', 'locationTrail: []', line)
        line = re.sub(r'locationTrail\s*\|\|\s*\[\]', '[]', line)
        line = re.sub(r'startLocation:\s*[^,}]+', 'startLocation: null', line)
        line = re.sub(r'endLocation:\s*[^,}]+', 'endLocation: null', line)
        line = re.sub(r'trail:\s*locationTrail', 'trail: []', line)
        line = re.sub(r'locationTrailCount:\s*\([^)]+\)\.length', 'locationTrailCount: 0', line)
        
        # Remove from dependency arrays
        line = re.sub(r',\s*locationTrail(?=[\],])', '', line)
        line = re.sub(r',\s*startLocation(?=[\],])', '', line)
        line = re.sub(r',\s*endLocation(?=[\],])', '', line)
        
        output_lines.append(line)
        i += 1
    
    # Write back
    with open('/app/frontend/src/pages/TimeTracking.jsx', 'w') as f:
        f.writelines(output_lines)
    
    print("✅ Location code removed safely")

if __name__ == '__main__':
    remove_location_code()
