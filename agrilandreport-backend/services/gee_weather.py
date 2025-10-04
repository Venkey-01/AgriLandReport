import ee
import sys
import json

# Authenticate and initialize GEE
try:
    ee.Initialize()
except Exception as e:
    ee.Authenticate()
    ee.Initialize()

def get_weather(lat, lon):
    # Example: Fetch ERA5 Daily Aggregates for the given point
    point = ee.Geometry.Point([float(lon), float(lat)])
    dataset = ee.ImageCollection('ECMWF/ERA5/DAILY') \
        .filterDate('2023-09-01', '2023-09-02') \
        .select(['mean_2m_air_temperature', 'total_precipitation', 'mean_2m_dewpoint_temperature', 'mean_10m_wind_speed'])
    image = dataset.first()
    if image is None:
        return None
    values = image.reduceRegion(
        reducer=ee.Reducer.first(),
        geometry=point,
        scale=10000
    ).getInfo()
    return values

def main():
    if len(sys.argv) != 3:
        print(json.dumps({'error': 'Usage: python gee_weather.py <lat> <lon>'}))
        sys.exit(1)
    lat = sys.argv[1]
    lon = sys.argv[2]
    result = get_weather(lat, lon)
    if result is None:
        print(json.dumps({'error': 'No data found'}))
    else:
        # Convert Kelvin to Celsius for temperature
        temp_c = result.get('mean_2m_air_temperature', None)
        if temp_c is not None:
            temp_c = float(temp_c) - 273.15
        humidity = result.get('mean_2m_dewpoint_temperature', None)
        wind_speed = result.get('mean_10m_wind_speed', None)
        precipitation = result.get('total_precipitation', None)
        print(json.dumps({
            'main': {
                'temp': round(temp_c, 1) if temp_c is not None else None,
                'humidity': humidity
            },
            'weather': [
                {'description': 'GEE ERA5 data'}
            ],
            'wind': {
                'speed': wind_speed
            },
            'precipitation': precipitation
        }))

if __name__ == '__main__':
    main()
