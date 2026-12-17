// macOS test fixture only. A transient MIDI destination with no output or forwarding.
#include <CoreMIDI/CoreMIDI.h>
#include <CoreFoundation/CoreFoundation.h>
#include <CoreAudio/HostTime.h>
#include <stdio.h>

static void receive(const MIDIPacketList *list, void *unused, void *other) {
    const MIDIPacket *packet = &list->packet[0];
    for (unsigned int i = 0; i < list->numPackets; i++) {
        if (packet->length == 1 && packet->data[0] == 0xf8) {
            const UInt64 received = AudioGetCurrentHostTime();
            printf("%.6f %.6f\n", AudioConvertHostTimeToNanos(packet->timeStamp) / 1e6,
                   AudioConvertHostTimeToNanos(received) / 1e6);
        }
        if (packet->length >= 3 && (packet->data[0] == 144 || packet->data[0] == 128)) {
            for (unsigned int offset = 0; offset + 2 < packet->length; offset += 3) {
                printf("note %llu %u %u %u\n", (unsigned long long)packet->timeStamp,
                       packet->data[offset], packet->data[offset+1], packet->data[offset+2]);
            }
        }
        packet = MIDIPacketNext(packet);
    }
}

int main(int argc, char **argv) {
    if (argc != 2) return 1;
    MIDIClientRef client;
    MIDIEndpointRef destination;
    CFStringRef name = CFStringCreateWithCString(NULL, argv[1], kCFStringEncodingUTF8);
    if (MIDIClientCreate(CFSTR("KO Studio timing test"), NULL, NULL, &client)) return 2;
    if (MIDIDestinationCreate(client, name, receive, NULL, &destination)) return 3;
    CFRelease(name);
    setbuf(stdout, NULL);
    puts("Ready");
    getchar();
    MIDIEndpointDispose(destination);
    MIDIClientDispose(client);
}
